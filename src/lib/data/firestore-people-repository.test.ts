import type { Firestore } from "../firebase/firestore";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Evaluation, Person } from "../domain/person";
import {
  PEOPLE_COLLECTION,
  createFirestorePeopleRepository,
  parsePersonDocument,
} from "./firestore-people-repository";
import { StoreError, type PeopleRepository } from "./people-repository";

interface DocRef {
  path: string;
  id: string;
}

/** Minimal in-memory stand-in for the Firestore modular SDK. */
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
  deleteDoc: async () => undefined,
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

const EVALUATION: Evaluation = {
  scores: {
    followThrough: 5,
    earlyWarning: 4,
    outputCare: 5,
    selfDirection: 4,
    carryVsDrag: 4,
    roleFitSkill: 5,
    coachability: 4,
    creditBlame: 5,
    costFairness: 4,
    currentBandwidth: 3,
  },
  bestSkill: "Visual design",
  notes: "Ships clean files.",
  updatedAt: "2026-01-12T09:00:00.000Z",
};

function makePerson(overrides: Partial<Person> = {}): Person {
  return {
    id: "p1",
    name: "Maya Okafor",
    role: "Designer",
    createdAt: "2026-01-10T09:00:00.000Z",
    updatedAt: "2026-01-10T09:00:00.000Z",
    evaluation: null,
    ...overrides,
  };
}

let repository: PeopleRepository;

beforeEach(() => {
  fake.documents.clear();
  fake.failures.list = null;
  fake.failures.write = null;
  fake.failures.transaction = null;
  repository = createFirestorePeopleRepository({} as Firestore);
});

describe("parsePersonDocument", () => {
  it("uses the document id and keeps an explicit null evaluation", () => {
    expect(
      parsePersonDocument("doc-1", {
        name: "Maya",
        role: "Designer",
        createdAt: "t1",
        updatedAt: "t2",
        evaluation: null,
      }),
    ).toEqual({
      id: "doc-1",
      name: "Maya",
      role: "Designer",
      createdAt: "t1",
      updatedAt: "t2",
      evaluation: null,
    });
  });

  it("treats a missing evaluation field as not evaluated", () => {
    const person = parsePersonDocument("doc-2", {
      name: "Luca",
      role: "Developer",
      createdAt: "t1",
      updatedAt: "t2",
    });
    expect(person.evaluation).toBeNull();
  });

  it("ignores any id stored inside the document body", () => {
    const person = parsePersonDocument("doc-1", {
      id: "spoofed",
      name: "Maya",
      role: "Designer",
      createdAt: "t1",
      updatedAt: "t2",
      evaluation: null,
    });
    expect(person.id).toBe("doc-1");
  });

  it("accepts a complete evaluation and copies it", () => {
    const person = parsePersonDocument("doc-1", {
      name: "Maya",
      role: "Designer",
      createdAt: "t1",
      updatedAt: "t2",
      evaluation: EVALUATION,
    });
    expect(person.evaluation).toEqual(EVALUATION);
    expect(person.evaluation).not.toBe(EVALUATION);
  });

  it.each([
    ["null data", null],
    ["a string", "nope"],
    ["missing fields", { name: "Only a name" }],
    ["non-string role", { name: "A", role: 4, createdAt: "t", updatedAt: "t" }],
  ])("rejects %s", (_label, data) => {
    expect(() => parsePersonDocument("doc-1", data)).toThrow(StoreError);
  });

  it("rejects malformed evaluations", () => {
    const base = { name: "A", role: "B", createdAt: "t", updatedAt: "t" };
    const malformed = [
      { ...base, evaluation: "great" },
      { ...base, evaluation: { ...EVALUATION, scores: { followThrough: 5 } } },
      {
        ...base,
        evaluation: { ...EVALUATION, scores: { ...EVALUATION.scores, outputCare: 9 } },
      },
      {
        ...base,
        evaluation: { ...EVALUATION, scores: { ...EVALUATION.scores, vibes: 5 } },
      },
      { ...base, evaluation: { ...EVALUATION, bestSkill: 42 } },
      { ...base, evaluation: { ...EVALUATION, notes: null } },
    ];
    for (const document of malformed) {
      expect(() => parsePersonDocument("doc-1", document)).toThrow(StoreError);
    }
  });

  it("rejects an empty document id", () => {
    expect(() =>
      parsePersonDocument("", { name: "A", role: "B", createdAt: "t", updatedAt: "t" }),
    ).toThrow(StoreError);
  });
});

describe("Firestore people repository", () => {
  it("lists an empty collection", async () => {
    await expect(repository.list()).resolves.toEqual([]);
  });

  it("inserts a person under people/<id> without duplicating the id in the body", async () => {
    const person = makePerson();

    await expect(repository.insert(person)).resolves.toEqual(person);

    const stored = fake.documents.get(PEOPLE_COLLECTION);
    expect(Array.from(stored!.keys())).toEqual(["p1"]);
    expect(stored!.get("p1")).toEqual({
      name: "Maya Okafor",
      role: "Designer",
      createdAt: "2026-01-10T09:00:00.000Z",
      updatedAt: "2026-01-10T09:00:00.000Z",
      evaluation: null,
    });
    expect(stored!.get("p1")).not.toHaveProperty("id");

    await expect(repository.get("p1")).resolves.toEqual(person);
    await expect(repository.list()).resolves.toEqual([person]);
  });

  it("returns null for a missing document", async () => {
    await expect(repository.get("missing")).resolves.toBeNull();
  });

  it("updates a document and returns the new person", async () => {
    await repository.insert(makePerson());

    const updated = await repository.update("p1", (person) => ({
      ...person,
      role: "Lead Designer",
      updatedAt: "2026-02-01T00:00:00.000Z",
    }));

    expect(updated).toMatchObject({ id: "p1", role: "Lead Designer" });
    await expect(repository.get("p1")).resolves.toEqual(updated);
  });

  it("persists an evaluation nested inside the document", async () => {
    await repository.insert(makePerson());

    await repository.update("p1", (person) => ({ ...person, evaluation: EVALUATION }));

    const stored = await repository.get("p1");
    expect(stored?.evaluation).toEqual(EVALUATION);
  });

  it("returns null and writes nothing when updating a missing person", async () => {
    const update = vi.fn(() => {
      throw new Error("update callback must not run for a missing document");
    });

    await expect(repository.update("missing", update)).resolves.toBeNull();
    expect(update).not.toHaveBeenCalled();
    expect(fake.documents.get(PEOPLE_COLLECTION)?.size ?? 0).toBe(0);
  });

  it("removes an existing person and reports whether it existed", async () => {
    await repository.insert(makePerson());

    await expect(repository.remove("p1")).resolves.toBe(true);
    await expect(repository.get("p1")).resolves.toBeNull();
    await expect(repository.remove("p1")).resolves.toBe(false);
  });

  it("fails loudly when a stored document has an unexpected shape", async () => {
    fake.write(PEOPLE_COLLECTION, "bad", { name: "Only a name" });
    await expect(repository.list()).rejects.toBeInstanceOf(StoreError);
    await expect(repository.get("bad")).rejects.toBeInstanceOf(StoreError);
  });

  it("wraps transaction failures in StoreError", async () => {
    await repository.insert(makePerson());

    fake.failures.transaction = new Error("permission-denied");
    await expect(repository.update("p1", (person) => person)).rejects.toThrow(StoreError);
    expect(fake.failures.transaction).toBeNull();

    fake.failures.transaction = new Error("deadline-exceeded");
    await expect(repository.remove("p1")).rejects.toThrow(StoreError);

    await expect(repository.get("p1")).resolves.toEqual(makePerson());
  });

  it("propagates read and write failures", async () => {
    fake.failures.list = new Error("unavailable");
    await expect(repository.list()).rejects.toThrow("unavailable");

    fake.failures.write = new Error("permission-denied");
    await expect(repository.insert(makePerson())).rejects.toThrow("permission-denied");
  });
});
