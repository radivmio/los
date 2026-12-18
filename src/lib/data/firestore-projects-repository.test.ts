import type { Firestore } from "firebase/firestore";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Project } from "../domain/project";
import {
  PROJECTS_COLLECTION,
  createFirestoreProjectRepository,
  parseProjectDocument,
} from "./firestore-projects-repository";
import { StoreError, type ProjectRepository } from "./projects-repository";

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

vi.mock("firebase/firestore", () => ({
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

function makeProject(overrides: Partial<Project> = {}): Project {
  return {
    id: "proj1",
    name: "Website relaunch",
    description: "New marketing site",
    status: "active",
    startDate: "2026-12-01",
    dueDate: "2026-12-31",
    roles: [
      {
        id: "r1",
        title: "Project lead",
        notes: "Runs the plan",
        personId: "p1",
        personIds: ["p1"],
      },
    ],
    tasks: [
      {
        id: "t1",
        title: "Draft plan",
        tags: ["launch"],
        timeMinutes: 45,
        energy: "high",
        dueDate: "2026-12-20",
        status: "open",
        completedAt: null,
        roleId: "r1",
        assigneeId: "p1",
        createdAt: "2026-12-17T09:00:00.000Z",
        updatedAt: "2026-12-17T09:00:00.000Z",
      },
    ],
    createdAt: "2026-12-17T09:00:00.000Z",
    updatedAt: "2026-12-17T09:00:00.000Z",
    ...overrides,
  };
}

function storedDocument(overrides: Record<string, unknown> = {}) {
  const fields: Record<string, unknown> = { ...makeProject() };
  delete fields.id;
  return { ...fields, ...overrides };
}

let repository: ProjectRepository;

beforeEach(() => {
  fake.documents.clear();
  fake.failures.list = null;
  fake.failures.write = null;
  fake.failures.transaction = null;
  repository = createFirestoreProjectRepository({} as Firestore);
});

describe("parseProjectDocument", () => {
  it("parses a stored project with roles and tasks", () => {
    expect(parseProjectDocument("proj1", storedDocument())).toEqual(makeProject());
  });

  it("normalizes legacy and multi-person role documents", () => {
    const legacy = parseProjectDocument(
      "proj1",
      storedDocument({
        roles: [
          {
            id: "r1",
            title: "Project lead",
            notes: "Runs the plan",
            personId: "p1",
          },
        ],
      }),
    );
    expect(legacy.roles).toEqual(makeProject().roles);

    const unassignedLegacy = parseProjectDocument(
      "proj1",
      storedDocument({
        roles: [{ id: "r1", title: "Project lead", notes: "Runs the plan", personId: null }],
      }),
    );
    expect(unassignedLegacy.roles[0]).toMatchObject({ personId: null, personIds: [] });

    const multi = parseProjectDocument(
      "proj1",
      storedDocument({
        roles: [
          {
            id: "r1",
            title: "Project lead",
            notes: "Runs the plan",
            personId: "p1",
            personIds: [" p2 ", "p2", "p3"],
          },
        ],
      }),
    );
    expect(multi.roles[0]).toEqual({
      id: "r1",
      title: "Project lead",
      notes: "Runs the plan",
      personId: "p2",
      personIds: ["p2", "p3"],
    });
  });

  it.each([
    ["null data", null],
    ["a string", "nope"],
    ["missing name", storedDocument({ name: "" })],
    ["unknown status", storedDocument({ status: "archived" })],
    ["invalid start date", storedDocument({ startDate: "2026-02-30" })],
    ["due before start", storedDocument({ dueDate: "2026-11-30" })],
    ["non-array roles", storedDocument({ roles: "none" })],
    ["non-array tasks", storedDocument({ tasks: null })],
    ["missing timestamps", storedDocument({ createdAt: 5 })],
  ])("rejects %s", (_label, data) => {
    expect(() => parseProjectDocument("proj1", data)).toThrow(StoreError);
  });

  it("rejects malformed role and task entries", () => {
    expect(() =>
      parseProjectDocument(
        "proj1",
        storedDocument({ roles: [{ id: "r1", title: "", notes: "", personId: null }] }),
      ),
    ).toThrow(StoreError);
    expect(() =>
      parseProjectDocument(
        "proj1",
        storedDocument({
          roles: [{ id: "r1", title: "Lead", notes: "", personId: 42 }],
        }),
      ),
    ).toThrow(StoreError);
    for (const role of [
      { id: "r1", title: "Lead", notes: "", personIds: "p1" },
      { id: "r1", title: "Lead", notes: "", personIds: ["p1", 42] },
      { id: "r1", title: "Lead", notes: "", personIds: ["p1", " "] },
      { id: "r1", title: "Lead", notes: "" },
    ]) {
      expect(() =>
        parseProjectDocument("proj1", storedDocument({ roles: [role] })),
      ).toThrow(StoreError);
    }
    expect(() =>
      parseProjectDocument(
        "proj1",
        storedDocument({
          roles: [{ id: "r1", title: "Lead", notes: "", personId: 42, personIds: ["p1"] }],
        }),
      ),
    ).toThrow(StoreError);
    expect(() =>
      parseProjectDocument(
        "proj1",
        storedDocument({
          tasks: [{ id: "t1", title: "Draft", tags: [], timeMinutes: 45, energy: "high", dueDate: "2026-12-20", status: "open", completedAt: null, roleId: null, assigneeId: null, createdAt: "x", updatedAt: "x" }],
        }),
      ),
    ).toThrow(StoreError);
  });

  it("rejects duplicate role and task ids", () => {
    const project = makeProject();
    expect(() =>
      parseProjectDocument(
        "proj1",
        storedDocument({ roles: [project.roles[0], project.roles[0]] }),
      ),
    ).toThrow(/duplicate role ids/);
    expect(() =>
      parseProjectDocument(
        "proj1",
        storedDocument({ tasks: [project.tasks[0], project.tasks[0]] }),
      ),
    ).toThrow(/duplicate task ids/);
  });

  it("parses and validates optional extra task assignments", () => {
    const baseTask = makeProject().tasks[0];
    const parsed = parseProjectDocument(
      "proj1",
      storedDocument({
        tasks: [
          {
            ...baseTask,
            extraAssignments: [
              { personId: "p2", roleId: "r2" },
              { personId: "p3", roleId: null },
            ],
          },
        ],
      }),
    );
    expect(parsed.tasks[0].extraAssignments).toEqual([
      { personId: "p2", roleId: "r2" },
      { personId: "p3", roleId: null },
    ]);

    const empty = parseProjectDocument(
      "proj1",
      storedDocument({ tasks: [{ ...baseTask, extraAssignments: [] }] }),
    );
    expect(empty.tasks[0]).not.toHaveProperty("extraAssignments");

    for (const extraAssignments of [
      "nope",
      ["nope"],
      [{ personId: 2, roleId: null }],
      [{ personId: "p2", roleId: "" }],
    ]) {
      expect(() =>
        parseProjectDocument(
          "proj1",
          storedDocument({ tasks: [{ ...baseTask, extraAssignments }] }),
        ),
      ).toThrow(StoreError);
    }
  });
});

describe("Firestore project repository", () => {
  it("lists and reads stored projects", async () => {
    await expect(repository.list()).resolves.toEqual([]);
    await repository.insert(makeProject());
    await repository.insert(makeProject({ id: "proj2", name: "Second" }));

    const listed = await repository.list();
    expect(listed.map((project) => project.id).sort()).toEqual(["proj1", "proj2"]);
    await expect(repository.get("proj1")).resolves.toEqual(makeProject());
    await expect(repository.get("missing")).resolves.toBeNull();
  });

  it("stores the project fields under projects/{id}", async () => {
    const created = await repository.insert(makeProject());
    expect(created).toEqual(makeProject());
    const stored = fake.documents.get(PROJECTS_COLLECTION)?.get("proj1");
    expect(stored).toEqual(storedDocument());
    expect(stored).not.toHaveProperty("id");
  });

  it("stores and clones role people arrays with both fields synced", async () => {
    const project = makeProject({
      roles: [
        {
          id: "r1",
          title: "Project lead",
          notes: "Runs the plan",
          personId: "p1",
          personIds: ["p1", "p2"],
        },
      ],
    });
    const created = await repository.insert(project);
    expect(created.roles[0]).toMatchObject({
      personId: "p1",
      personIds: ["p1", "p2"],
    });
    created.roles[0].personIds.push("changed");
    created.roles[0].personId = "changed";
    const stored = await repository.get("proj1");
    expect(stored?.roles[0]).toEqual({
      id: "r1",
      title: "Project lead",
      notes: "Runs the plan",
      personId: "p1",
      personIds: ["p1", "p2"],
    });
    const raw = fake.documents.get(PROJECTS_COLLECTION)?.get("proj1");
    expect(raw?.roles).toEqual([
      {
        id: "r1",
        title: "Project lead",
        notes: "Runs the plan",
        personId: "p1",
        personIds: ["p1", "p2"],
      },
    ]);
  });

  it("stores and clones optional extra task assignments", async () => {
    const project = makeProject();
    const withExtras: Project = {
      ...project,
      tasks: [
        {
          ...project.tasks[0],
          extraAssignments: [{ personId: "p2", roleId: "r2" }],
        },
      ],
    };
    const created = await repository.insert(withExtras);
    expect(created.tasks[0].extraAssignments).toEqual([{ personId: "p2", roleId: "r2" }]);
    created.tasks[0].extraAssignments![0].personId = "changed";
    const stored = await repository.get("proj1");
    expect(stored?.tasks[0].extraAssignments).toEqual([{ personId: "p2", roleId: "r2" }]);

    await repository.update("proj1", (current) => ({
      ...current,
      tasks: current.tasks.map((task) => {
        const rest = { ...task };
        delete rest.extraAssignments;
        return rest;
      }),
    }));
    const cleared = await repository.get("proj1");
    expect(cleared?.tasks[0]).not.toHaveProperty("extraAssignments");
  });

  it("updates a project inside a transaction", async () => {
    await repository.insert(makeProject());
    const updated = await repository.update("proj1", (current) => ({
      ...current,
      name: "Relaunch v2",
      status: "paused",
      updatedAt: "2026-12-18T09:00:00.000Z",
    }));
    expect(updated).toMatchObject({ name: "Relaunch v2", status: "paused" });
    await expect(repository.get("proj1")).resolves.toMatchObject({ name: "Relaunch v2" });
  });

  it("returns null when updating a missing project", async () => {
    await expect(repository.update("missing", (current) => current)).resolves.toBeNull();
  });

  it("removes a project and reports whether it existed", async () => {
    await repository.insert(makeProject());
    await expect(repository.remove("proj1")).resolves.toBe(true);
    await expect(repository.get("proj1")).resolves.toBeNull();
    await expect(repository.remove("proj1")).resolves.toBe(false);
  });

  it("wraps storage failures in StoreError", async () => {
    fake.failures.list = new Error("offline");
    await expect(repository.list()).rejects.toThrow(StoreError);
    fake.failures.transaction = new Error("contention");
    await expect(repository.update("proj1", (current) => current)).rejects.toThrow(StoreError);
    fake.failures.transaction = new Error("contention");
    await expect(repository.remove("proj1")).rejects.toThrow(StoreError);
  });
});
