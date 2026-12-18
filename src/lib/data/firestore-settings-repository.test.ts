import type { Firestore } from "firebase/firestore";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { FeatureId, WorkspaceSettings } from "../domain/settings";
import {
  SETTINGS_COLLECTION,
  WORKSPACE_SETTINGS_ID,
  createFirestoreSettingsRepository,
  parseSettingsDocument,
} from "./firestore-settings-repository";
import { StoreError, type SettingsRepository } from "./settings-repository";

interface DocRef {
  path: string;
  id: string;
}

const fake = vi.hoisted(() => {
  const documents = new Map<string, Map<string, Record<string, unknown>>>();
  const failures = { write: null as Error | null };

  const snapshotOf = (path: string, id: string) => {
    const value = documents.get(path)?.get(id);
    return {
      id,
      exists: () => value !== undefined,
      data: () => (value === undefined ? undefined : structuredClone(value)),
    };
  };

  return { documents, failures, snapshotOf };
});

vi.mock("firebase/firestore", () => ({
  doc: (_db: unknown, name: string, id: string) => ({ path: name, id }),
  getDoc: async (reference: DocRef) => fake.snapshotOf(reference.path, reference.id),
  setDoc: async (reference: DocRef, value: Record<string, unknown>) => {
    if (fake.failures.write) {
      const error = fake.failures.write;
      fake.failures.write = null;
      throw error;
    }
    if (!fake.documents.has(reference.path)) {
      fake.documents.set(reference.path, new Map());
    }
    fake.documents.get(reference.path)!.set(reference.id, structuredClone(value));
  },
}));

let repository: SettingsRepository;

const DEFAULT_ORDER: FeatureId[] = ["home", "shortcuts", "people", "tasks", "projects", "notes", "calendar"];

beforeEach(() => {
  fake.documents.clear();
  fake.failures.write = null;
  repository = createFirestoreSettingsRepository({} as Firestore);
});

describe("parseSettingsDocument", () => {
  it("returns normalized settings with the default order for legacy documents", () => {
    const parsed = parseSettingsDocument("workspace", {
      hiddenFeatures: ["tasks", "tasks", "people"],
      updatedAt: "2026-12-17T10:00:00.000Z",
    });
    expect(parsed).toEqual({
      hiddenFeatures: ["tasks", "people"],
      featureOrder: DEFAULT_ORDER,
      updatedAt: "2026-12-17T10:00:00.000Z",
    });
  });

  it("keeps a saved feature order", () => {
    const parsed = parseSettingsDocument("workspace", {
      hiddenFeatures: [],
      featureOrder: ["calendar", "tasks", "home", "people"],
      updatedAt: null,
    });
    expect(parsed.featureOrder).toEqual([
      "calendar",
      "tasks",
      "home",
      "people",
      "shortcuts",
      "projects",
      "notes",
    ]);
  });

  it("appends features missing from a partial saved order", () => {
    const parsed = parseSettingsDocument("workspace", {
      hiddenFeatures: [],
      featureOrder: ["tasks"],
      updatedAt: null,
    });
    expect(parsed.featureOrder).toEqual([
      "tasks",
      "home",
      "shortcuts",
      "people",
      "projects",
      "notes",
      "calendar",
    ]);
  });

  it("accepts a null updatedAt", () => {
    expect(
      parseSettingsDocument("workspace", { hiddenFeatures: [], updatedAt: null }),
    ).toEqual({ hiddenFeatures: [], featureOrder: DEFAULT_ORDER, updatedAt: null });
  });

  it.each([
    ["null data", null],
    ["a string", "nope"],
    ["missing hiddenFeatures", { updatedAt: null }],
    ["non-array hiddenFeatures", { hiddenFeatures: "tasks", updatedAt: null }],
    ["unknown feature id", { hiddenFeatures: ["billing"], updatedAt: null }],
    ["non-string feature id", { hiddenFeatures: [42], updatedAt: null }],
    ["non-string updatedAt", { hiddenFeatures: [], updatedAt: 123 }],
    ["non-array featureOrder", { hiddenFeatures: [], featureOrder: "home", updatedAt: null }],
    ["unknown order id", { hiddenFeatures: [], featureOrder: ["billing"], updatedAt: null }],
    ["non-string order id", { hiddenFeatures: [], featureOrder: [7], updatedAt: null }],
  ])("rejects %s", (_label, data) => {
    expect(() => parseSettingsDocument("workspace", data)).toThrow(StoreError);
  });

  it("rejects an empty document id", () => {
    expect(() => parseSettingsDocument("", { hiddenFeatures: [], updatedAt: null })).toThrow(
      StoreError,
    );
  });
});

describe("Firestore settings repository", () => {
  it("returns null before anything is saved", async () => {
    await expect(repository.get()).resolves.toBeNull();
  });

  it("saves to settings/workspace and reads it back", async () => {
    const settings: WorkspaceSettings = {
      hiddenFeatures: ["tasks"],
      featureOrder: ["people", "home", "shortcuts", "tasks", "projects", "notes", "calendar"],
      updatedAt: "2026-12-17T10:00:00.000Z",
    };

    await expect(repository.save(settings)).resolves.toEqual(settings);

    const stored = fake.documents.get(SETTINGS_COLLECTION)?.get(WORKSPACE_SETTINGS_ID);
    expect(stored).toEqual({
      hiddenFeatures: ["tasks"],
      featureOrder: ["people", "home", "shortcuts", "tasks", "projects", "notes", "calendar"],
      updatedAt: "2026-12-17T10:00:00.000Z",
    });
    await expect(repository.get()).resolves.toEqual(settings);
  });

  it("fails loudly when the stored document has an unexpected shape", async () => {
    fake.documents.set(
      SETTINGS_COLLECTION,
      new Map([[WORKSPACE_SETTINGS_ID, { hiddenFeatures: "wrong" }]]),
    );
    await expect(repository.get()).rejects.toBeInstanceOf(StoreError);
  });

  it("wraps write failures in StoreError", async () => {
    fake.failures.write = new Error("permission-denied");
    await expect(
      repository.save({ hiddenFeatures: [], featureOrder: [...DEFAULT_ORDER], updatedAt: null }),
    ).rejects.toThrow(StoreError);
  });
});
