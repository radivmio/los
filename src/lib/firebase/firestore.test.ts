import { afterEach, describe, expect, it, vi } from "vitest";
import {
  collection,
  doc,
  getDb,
  getDoc,
  getDocs,
  runTransaction,
  setDoc,
  type Firestore,
} from "./firestore";

afterEach(() => {
  vi.unstubAllEnvs();
});

interface FakeAdminRef {
  id: string;
  path: string;
  get: () => Promise<{
    id: string;
    exists: boolean;
    data: () => Record<string, unknown> | undefined;
  }>;
  set: (data: Record<string, unknown>) => Promise<void>;
}

function createFakeAdminDb() {
  const writes: Array<{ path: string; data: Record<string, unknown> }> = [];
  const deletes: string[] = [];
  const documents = new Map<string, Record<string, unknown>>([
    ["tasks/t1", { title: "Existing" }],
  ]);

  const makeRef = (name: string, id: string): FakeAdminRef => ({
    id,
    path: `${name}/${id}`,
    get: async () => {
      const value = documents.get(`${name}/${id}`);
      return {
        id,
        exists: value !== undefined,
        data: () => value,
      };
    },
    set: async (data) => {
      writes.push({ path: `${name}/${id}`, data });
      documents.set(`${name}/${id}`, data);
    },
  });

  const makeCollection = (name: string) => ({
    path: name,
    doc: (id: string) => makeRef(name, id),
    get: async () => {
      const docs = Array.from(documents.entries())
        .filter(([path]) => path.startsWith(`${name}/`))
        .map(([path, value]) => ({
          id: path.slice(name.length + 1),
          exists: true,
          data: () => value,
        }));
      return { docs };
    },
  });

  const db = {
    collection: (name: string) => makeCollection(name),
    runTransaction: async <T>(
      update: (transaction: {
        get: (reference: FakeAdminRef) => Promise<{
          id: string;
          exists: boolean;
          data: () => Record<string, unknown> | undefined;
        }>;
        set: (reference: FakeAdminRef, data: Record<string, unknown>) => void;
        delete: (reference: FakeAdminRef) => void;
      }) => Promise<T>,
    ): Promise<T> => {
      const pending: Array<() => void> = [];
      const transaction = {
        get: async (reference: FakeAdminRef) => reference.get(),
        set: (reference: FakeAdminRef, data: Record<string, unknown>) => {
          pending.push(() => {
            writes.push({ path: reference.path, data });
          });
        },
        delete: (reference: FakeAdminRef) => {
          pending.push(() => {
            deletes.push(reference.path);
          });
        },
      };
      const result = await update(transaction);
      pending.forEach((apply) => apply());
      return result;
    },
  };

  return { db: db as unknown as Firestore, writes, deletes, documents };
}

describe("Firestore compatibility adapter", () => {
  it("builds collection and document references on the Admin SDK", () => {
    const { db } = createFakeAdminDb();
    expect((collection(db, "tasks") as unknown as { path: string }).path).toBe("tasks");
    const reference = doc(db, "tasks", "t1") as unknown as { path: string; id: string };
    expect(reference.path).toBe("tasks/t1");
    expect(reference.id).toBe("t1");
  });

  it("wraps Admin snapshots with an exists() function", async () => {
    const { db } = createFakeAdminDb();
    const existing = await getDoc(doc(db, "tasks", "t1"));
    expect(existing.exists()).toBe(true);
    expect(existing.data()).toEqual({ title: "Existing" });

    const missing = await getDoc(doc(db, "tasks", "missing"));
    expect(missing.exists()).toBe(false);
    expect(missing.data()).toBeUndefined();
  });

  it("lists collection documents with ids and data", async () => {
    const { db } = createFakeAdminDb();
    const snapshot = await getDocs(collection(db, "tasks"));
    expect(snapshot.size).toBe(1);
    expect(snapshot.docs.map((entry) => entry.id)).toEqual(["t1"]);
    expect(snapshot.docs[0].data()).toEqual({ title: "Existing" });
  });

  it("writes documents through the Admin reference", async () => {
    const { db, writes } = createFakeAdminDb();
    const reference = doc(db, "tasks", "t2");
    await setDoc(reference, { title: "New" });
    expect(writes).toEqual([{ path: "tasks/t2", data: { title: "New" } }]);
  });

  it("wraps Admin transactions with exists() snapshots and commit callbacks", async () => {
    const { db, writes, deletes } = createFakeAdminDb();
    const result = await runTransaction(db, async (transaction) => {
      const reference = doc(db, "tasks", "t1");
      const snapshot = await transaction.get(reference);
      expect(snapshot.exists()).toBe(true);
      transaction.set(reference, { title: "Updated" });
      transaction.delete(reference);
      return "done";
    });
    expect(result).toBe("done");
    expect(writes).toEqual([{ path: "tasks/t1", data: { title: "Updated" } }]);
    expect(deletes).toEqual(["tasks/t1"]);
  });

  it("fails closed in production without Admin credentials", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("FIREBASE_SERVICE_ACCOUNT_JSON", "");
    vi.stubEnv("FIREBASE_PROJECT_ID", "");
    vi.stubEnv("FIREBASE_CLIENT_EMAIL", "");
    vi.stubEnv("FIREBASE_PRIVATE_KEY", "");
    expect(() => getDb()).toThrow(/credentials are not configured/);
  });
});
