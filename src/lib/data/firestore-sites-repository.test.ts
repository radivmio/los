import type { Firestore } from "../firebase/firestore";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Site } from "../domain/site";
import {
  createFirestoreSiteRepository,
  parseSiteDocument,
} from "./firestore-sites-repository";
import { StoreError, type SiteRepository } from "./sites-repository";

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
        pending.push(() => fake.documents.get(reference.path)?.delete(reference.id));
      },
    };
    const result = await update(transaction);
    for (const commit of pending) {
      commit();
    }
    return result;
  },
}));

const db = {} as Firestore;

function makeSite(overrides: Partial<Site> = {}): Site {
  return {
    id: "s1",
    title: "YouTube",
    url: "https://youtube.com/",
    description: "Channels",
    visits: 0,
    lastVisitedAt: null,
    createdAt: "2026-12-17T09:00:00.000Z",
    updatedAt: "2026-12-17T09:00:00.000Z",
    ...overrides,
  };
}

function storedDocument(overrides: Record<string, unknown> = {}) {
  return {
    title: "YouTube",
    url: "https://youtube.com/",
    description: "Channels",
    createdAt: "2026-12-17T09:00:00.000Z",
    updatedAt: "2026-12-17T09:00:00.000Z",
    ...overrides,
  };
}

beforeEach(() => {
  fake.documents.clear();
  fake.failures.list = null;
  fake.failures.write = null;
  fake.failures.transaction = null;
});

describe("parseSiteDocument", () => {
  it("parses a valid document with the id from the document", () => {
    expect(parseSiteDocument("s1", storedDocument())).toEqual(makeSite());
  });

  it("defaults legacy documents without visit fields to zero visits", () => {
    const parsed = parseSiteDocument("s1", storedDocument());
    expect(parsed.visits).toBe(0);
    expect(parsed.lastVisitedAt).toBeNull();
  });

  it("parses explicit visit counts and timestamps", () => {
    expect(
      parseSiteDocument(
        "s1",
        storedDocument({
          visits: 4,
          lastVisitedAt: "2026-12-18T10:00:00.000Z",
        }),
      ),
    ).toEqual(
      makeSite({ visits: 4, lastVisitedAt: "2026-12-18T10:00:00.000Z" }),
    );
  });

  it.each([
    ["empty id", "", storedDocument()],
    ["non-object data", "s1", "nope"],
    ["missing title", "s1", storedDocument({ title: undefined })],
    ["empty title", "s1", storedDocument({ title: "  " })],
    ["overlong url", "s1", storedDocument({ url: "x".repeat(501) })],
    ["non-string description", "s1", storedDocument({ description: 42 })],
    ["negative visits", "s1", storedDocument({ visits: -1 })],
    ["fractional visits", "s1", storedDocument({ visits: 1.5 })],
    ["string visits", "s1", storedDocument({ visits: "3" })],
    ["non-string lastVisitedAt", "s1", storedDocument({ lastVisitedAt: 42 })],
    ["missing timestamps", "s1", storedDocument({ createdAt: undefined })],
  ])("rejects %s", (_label, id, data) => {
    expect(() => parseSiteDocument(id, data)).toThrow(StoreError);
  });
});

describe("FirestoreSiteRepository", () => {
  it("lists, inserts, updates, and removes sites", async () => {
    const repository: SiteRepository = createFirestoreSiteRepository(db);
    expect(await repository.list()).toEqual([]);
    expect(await repository.get("missing")).toBeNull();

    const site = makeSite();
    await repository.insert(site);
    expect(await repository.list()).toEqual([site]);
    expect(await repository.get("s1")).toEqual(site);

    const updated = await repository.update("s1", (current) => ({
      ...current,
      title: "YouTube Music",
      visits: current.visits + 1,
      lastVisitedAt: "2026-12-18T09:00:00.000Z",
      updatedAt: "2026-12-18T09:00:00.000Z",
    }));
    expect(updated).toMatchObject({
      title: "YouTube Music",
      visits: 1,
      lastVisitedAt: "2026-12-18T09:00:00.000Z",
    });
    expect(await repository.get("s1")).toMatchObject({
      title: "YouTube Music",
      visits: 1,
      lastVisitedAt: "2026-12-18T09:00:00.000Z",
    });
    expect(await repository.update("missing", (current) => current)).toBeNull();

    expect(await repository.remove("s1")).toBe(true);
    expect(await repository.remove("s1")).toBe(false);
    expect(await repository.list()).toEqual([]);
  });

  it("surfaces read and write failures as StoreError", async () => {
    const repository = createFirestoreSiteRepository(db);
    fake.failures.list = new Error("offline");
    await expect(repository.list()).rejects.toThrow("offline");

    fake.failures.write = new Error("denied");
    await expect(repository.insert(makeSite())).rejects.toThrow("denied");

    await repository.insert(makeSite());
    fake.failures.transaction = new Error("aborted");
    await expect(repository.update("s1", (current) => current)).rejects.toThrow(StoreError);
  });
});
