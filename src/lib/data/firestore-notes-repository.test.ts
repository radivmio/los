import type { Firestore } from "../firebase/firestore";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { StickyNote } from "../domain/note";
import {
  NOTES_COLLECTION,
  createFirestoreNoteRepository,
  parseNoteDocument,
} from "./firestore-notes-repository";
import { StoreError, type NoteRepository } from "./notes-repository";

interface DocRef {
  path: string;
  id: string;
}

const fake = vi.hoisted(() => {
  const documents = new Map<string, Map<string, Record<string, unknown>>>();
  const failures = {
    list: null as Error | null,
    write: null as Error | null,
    transaction: null as Error | null,
  };

  const snapshotOf = (path: string, id: string) => {
    const value = documents.get(path)?.get(id);
    return {
      id,
      exists: () => value !== undefined,
      data: () => (value === undefined ? undefined : structuredClone(value)),
    };
  };

  const write = (path: string, id: string, value: Record<string, unknown>) => {
    if (!documents.has(path)) {
      documents.set(path, new Map());
    }
    documents.get(path)!.set(id, structuredClone(value));
  };

  return { documents, failures, snapshotOf, write };
});

vi.mock("../firebase/firestore", () => ({
  collection: (_db: unknown, name: string) => ({ path: name }),
  doc: (_db: unknown, name: string, id: string) => ({ path: name, id }),
  getDocs: async (reference: { path: string }) => {
    if (fake.failures.list) {
      const error = fake.failures.list;
      fake.failures.list = null;
      throw error;
    }
    const entries = Array.from((fake.documents.get(reference.path) ?? new Map()).entries());
    const docs = entries.map(([id, value]) => ({
      id,
      data: () => structuredClone(value),
      exists: () => true,
    }));
    return { docs, size: docs.length };
  },
  getDoc: async (reference: DocRef) => fake.snapshotOf(reference.path, reference.id),
  setDoc: async (reference: DocRef, value: Record<string, unknown>) => {
    if (fake.failures.write) {
      const error = fake.failures.write;
      fake.failures.write = null;
      throw error;
    }
    fake.write(reference.path, reference.id, value);
  },
  runTransaction: async (_db: unknown, update: (tx: unknown) => Promise<unknown>) => {
    if (fake.failures.transaction) {
      const error = fake.failures.transaction;
      fake.failures.transaction = null;
      throw error;
    }
    const pending: Array<() => void> = [];
    const transaction = {
      get: async (reference: DocRef) => fake.snapshotOf(reference.path, reference.id),
      set: (reference: DocRef, value: Record<string, unknown>) => {
        pending.push(() => fake.write(reference.path, reference.id, value));
      },
      delete: (reference: DocRef) => {
        pending.push(() => {
          fake.documents.get(reference.path)?.delete(reference.id);
        });
      },
    };
    const result = await update(transaction);
    pending.forEach((apply) => apply());
    return result;
  },
}));

function makeNote(overrides: Partial<StickyNote> = {}): StickyNote {
  return {
    id: "n1",
    body: "Ask about the boiler receipt",
    tags: ["home", "admin"],
    createdAt: "2026-12-17T09:00:00.000Z",
    updatedAt: "2026-12-17T09:00:00.000Z",
    ...overrides,
  };
}

function storedDocument(overrides: Record<string, unknown> = {}) {
  return {
    body: "Ask about the boiler receipt",
    tags: ["home", "admin"],
    createdAt: "2026-12-17T09:00:00.000Z",
    updatedAt: "2026-12-17T09:00:00.000Z",
    ...overrides,
  };
}

let repository: NoteRepository;

beforeEach(() => {
  fake.documents.clear();
  fake.failures.list = null;
  fake.failures.write = null;
  fake.failures.transaction = null;
  repository = createFirestoreNoteRepository({} as Firestore);
});

describe("parseNoteDocument", () => {
  it("uses the document id and copies the tag list", () => {
    const data = storedDocument({ id: "spoofed" });
    const note = parseNoteDocument("doc-1", data);
    expect(note).toEqual({ id: "doc-1", ...storedDocument() });
    expect(note.tags).not.toBe(data.tags);
  });

  it.each([
    ["null data", null],
    ["a string", "nope"],
    ["missing fields", { body: "Only a note" }],
    ["blank body", storedDocument({ body: "   " })],
    ["non-string body", storedDocument({ body: 12 })],
    ["oversized body", storedDocument({ body: "a".repeat(2001) })],
    ["empty tags", storedDocument({ tags: [] })],
    ["non-string tag", storedDocument({ tags: ["ok", 4] })],
    ["too many tags", storedDocument({ tags: Array.from({ length: 9 }, (_, i) => `t${i}`) })],
    ["missing timestamps", storedDocument({ createdAt: undefined })],
    ["non-string updatedAt", storedDocument({ updatedAt: 123 })],
  ])("rejects %s", (_label, data) => {
    expect(() => parseNoteDocument("doc-1", data)).toThrow(StoreError);
  });

  it("rejects an empty document id", () => {
    expect(() => parseNoteDocument("", storedDocument())).toThrow(StoreError);
  });
});

describe("Firestore note repository", () => {
  it("lists an empty collection", async () => {
    await expect(repository.list()).resolves.toEqual([]);
  });

  it("inserts a note under notes/<id> without duplicating the id in the body", async () => {
    const note = makeNote();

    await expect(repository.insert(note)).resolves.toEqual(note);

    const stored = fake.documents.get(NOTES_COLLECTION);
    expect(Array.from(stored!.keys())).toEqual(["n1"]);
    expect(stored!.get("n1")).toEqual(storedDocument());
    expect(stored!.get("n1")).not.toHaveProperty("id");

    await expect(repository.get("n1")).resolves.toEqual(note);
    await expect(repository.list()).resolves.toEqual([note]);
  });

  it("returns null for a missing document", async () => {
    await expect(repository.get("missing")).resolves.toBeNull();
  });

  it("updates a document and returns the new note", async () => {
    await repository.insert(makeNote());

    const updated = await repository.update("n1", (note) => ({
      ...note,
      body: "Updated note",
      tags: ["errand"],
      updatedAt: "2026-12-18T10:00:00.000Z",
    }));

    expect(updated).toMatchObject({
      id: "n1",
      body: "Updated note",
      tags: ["errand"],
      createdAt: "2026-12-17T09:00:00.000Z",
      updatedAt: "2026-12-18T10:00:00.000Z",
    });
    await expect(repository.get("n1")).resolves.toEqual(updated);
  });

  it("returns null and writes nothing when updating a missing note", async () => {
    const update = vi.fn(() => {
      throw new Error("update callback must not run for a missing document");
    });

    await expect(repository.update("missing", update)).resolves.toBeNull();
    expect(update).not.toHaveBeenCalled();
    expect(fake.documents.get(NOTES_COLLECTION)?.size ?? 0).toBe(0);
  });

  it("removes an existing note and reports whether it existed", async () => {
    await repository.insert(makeNote());

    await expect(repository.remove("n1")).resolves.toBe(true);
    await expect(repository.get("n1")).resolves.toBeNull();
    await expect(repository.remove("n1")).resolves.toBe(false);
  });

  it("fails loudly when a stored document has an unexpected shape", async () => {
    fake.write(NOTES_COLLECTION, "bad", { body: "Only a note" });
    await expect(repository.list()).rejects.toBeInstanceOf(StoreError);
    await expect(repository.get("bad")).rejects.toBeInstanceOf(StoreError);
  });

  it("wraps transaction failures in StoreError", async () => {
    await repository.insert(makeNote());

    fake.failures.transaction = new Error("permission-denied");
    await expect(repository.update("n1", (note) => note)).rejects.toThrow(StoreError);
    expect(fake.failures.transaction).toBeNull();

    fake.failures.transaction = new Error("deadline-exceeded");
    await expect(repository.remove("n1")).rejects.toThrow(StoreError);

    await expect(repository.get("n1")).resolves.toEqual(makeNote());
  });

  it("propagates read and write failures", async () => {
    fake.failures.list = new Error("unavailable");
    await expect(repository.list()).rejects.toThrow("unavailable");

    fake.failures.write = new Error("permission-denied");
    await expect(repository.insert(makeNote())).rejects.toThrow("permission-denied");
  });
});
