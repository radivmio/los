import type { Firestore } from "../firebase/firestore";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Task } from "../domain/task";
import {
  TASKS_COLLECTION,
  createFirestoreTaskRepository,
  parseTaskDocument,
} from "./firestore-tasks-repository";
import { StoreError, type TaskRepository } from "./tasks-repository";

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

function makeTask(overrides: Partial<Task> = {}): Task {
  return {
    id: "t1",
    title: "Call the bank",
    tags: ["admin", "phone"],
    timeMinutes: 30,
    energy: "medium",
    dueDate: "2026-12-20",
    status: "open",
    completedAt: null,
    createdAt: "2026-12-17T09:00:00.000Z",
    updatedAt: "2026-12-17T09:00:00.000Z",
    ...overrides,
  };
}

function storedDocument(overrides: Record<string, unknown> = {}) {
  return {
    title: "Call the bank",
    tags: ["admin", "phone"],
    timeMinutes: 30,
    energy: "medium",
    dueDate: "2026-12-20",
    status: "open",
    completedAt: null,
    createdAt: "2026-12-17T09:00:00.000Z",
    updatedAt: "2026-12-17T09:00:00.000Z",
    ...overrides,
  };
}

let repository: TaskRepository;

beforeEach(() => {
  fake.documents.clear();
  fake.failures.list = null;
  fake.failures.write = null;
  fake.failures.transaction = null;
  repository = createFirestoreTaskRepository({} as Firestore);
});

describe("parseTaskDocument", () => {
  it("uses the document id and copies the tag list", () => {
    const data = storedDocument({ id: "spoofed" });
    const task = parseTaskDocument("doc-1", data);
    expect(task).toEqual({ id: "doc-1", ...storedDocument() });
    expect(task.tags).not.toBe(data.tags);
  });

  it.each([
    ["null data", null],
    ["a string", "nope"],
    ["missing fields", { title: "Only a title" }],
    ["blank title", storedDocument({ title: "   " })],
    ["empty tags", storedDocument({ tags: [] })],
    ["non-string tag", storedDocument({ tags: ["ok", 4] })],
    ["too many tags", storedDocument({ tags: Array.from({ length: 9 }, (_, i) => `t${i}`) })],
    ["zero time", storedDocument({ timeMinutes: 0 })],
    ["fractional time", storedDocument({ timeMinutes: 1.5 })],
    ["text time", storedDocument({ timeMinutes: "30" })],
    ["unknown energy", storedDocument({ energy: "extreme" })],
    ["bad due date", storedDocument({ dueDate: "2026-02-30" })],
    ["unknown status", storedDocument({ status: "archived" })],
    ["non-string completedAt", storedDocument({ completedAt: 123 })],
    ["missing timestamps", storedDocument({ createdAt: undefined })],
  ])("rejects %s", (_label, data) => {
    expect(() => parseTaskDocument("doc-1", data)).toThrow(StoreError);
  });

  it("treats legacy documents without status fields as open", () => {
    const legacy = storedDocument();
    delete (legacy as Record<string, unknown>).status;
    delete (legacy as Record<string, unknown>).completedAt;
    expect(parseTaskDocument("doc-1", legacy)).toMatchObject({
      id: "doc-1",
      status: "open",
      completedAt: null,
    });
  });

  it("parses done tasks with a completion timestamp", () => {
    const done = parseTaskDocument(
      "doc-1",
      storedDocument({ status: "done", completedAt: "2026-12-18T10:00:00.000Z" }),
    );
    expect(done.status).toBe("done");
    expect(done.completedAt).toBe("2026-12-18T10:00:00.000Z");
  });

  it("rejects an empty document id", () => {
    expect(() => parseTaskDocument("", storedDocument())).toThrow(StoreError);
  });
});

describe("Firestore task repository", () => {
  it("lists an empty collection", async () => {
    await expect(repository.list()).resolves.toEqual([]);
  });

  it("inserts a task under tasks/<id> without duplicating the id in the body", async () => {
    const task = makeTask();

    await expect(repository.insert(task)).resolves.toEqual(task);

    const stored = fake.documents.get(TASKS_COLLECTION);
    expect(Array.from(stored!.keys())).toEqual(["t1"]);
    expect(stored!.get("t1")).toEqual(storedDocument());
    expect(stored!.get("t1")).not.toHaveProperty("id");

    await expect(repository.get("t1")).resolves.toEqual(task);
    await expect(repository.list()).resolves.toEqual([task]);
  });

  it("returns null for a missing document", async () => {
    await expect(repository.get("missing")).resolves.toBeNull();
  });

  it("updates a document and returns the new task", async () => {
    await repository.insert(makeTask());

    const updated = await repository.update("t1", (task) => ({
      ...task,
      title: "Call the bank back",
      tags: ["admin", "urgent"],
      energy: "high",
      timeMinutes: 60,
      updatedAt: "2026-12-18T10:00:00.000Z",
    }));

    expect(updated).toMatchObject({
      id: "t1",
      title: "Call the bank back",
      tags: ["admin", "urgent"],
      energy: "high",
      timeMinutes: 60,
    });
    await expect(repository.get("t1")).resolves.toEqual(updated);
  });

  it("returns null and writes nothing when updating a missing task", async () => {
    const update = vi.fn(() => {
      throw new Error("update callback must not run for a missing document");
    });

    await expect(repository.update("missing", update)).resolves.toBeNull();
    expect(update).not.toHaveBeenCalled();
    expect(fake.documents.get(TASKS_COLLECTION)?.size ?? 0).toBe(0);
  });

  it("removes an existing task and reports whether it existed", async () => {
    await repository.insert(makeTask());

    await expect(repository.remove("t1")).resolves.toBe(true);
    await expect(repository.get("t1")).resolves.toBeNull();
    await expect(repository.remove("t1")).resolves.toBe(false);
  });

  it("fails loudly when a stored document has an unexpected shape", async () => {
    fake.write(TASKS_COLLECTION, "bad", { title: "Only a title" });
    await expect(repository.list()).rejects.toBeInstanceOf(StoreError);
    await expect(repository.get("bad")).rejects.toBeInstanceOf(StoreError);
  });

  it("wraps transaction failures in StoreError", async () => {
    await repository.insert(makeTask());

    fake.failures.transaction = new Error("permission-denied");
    await expect(repository.update("t1", (task) => task)).rejects.toThrow(StoreError);
    expect(fake.failures.transaction).toBeNull();

    fake.failures.transaction = new Error("deadline-exceeded");
    await expect(repository.remove("t1")).rejects.toThrow(StoreError);

    await expect(repository.get("t1")).resolves.toEqual(makeTask());
  });

  it("propagates read and write failures", async () => {
    fake.failures.list = new Error("unavailable");
    await expect(repository.list()).rejects.toThrow("unavailable");

    fake.failures.write = new Error("permission-denied");
    await expect(repository.insert(makeTask())).rejects.toThrow("permission-denied");
  });
});
