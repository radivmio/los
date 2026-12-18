import type {
  CollectionReference as AdminCollectionReference,
  DocumentData as AdminDocumentData,
  DocumentReference as AdminDocumentReference,
  DocumentSnapshot as AdminDocumentSnapshot,
  Firestore as AdminFirestore,
} from "firebase-admin/firestore";
import {
  collection as webCollection,
  doc as webDoc,
  getDoc as webGetDoc,
  getDocs as webGetDocs,
  runTransaction as webRunTransaction,
  setDoc as webSetDoc,
  type CollectionReference as WebCollectionReference,
  type DocumentData as WebDocumentData,
  type DocumentReference as WebDocumentReference,
} from "firebase/firestore";
import { getAdminDb, hasFirebaseAdminCredentials } from "./admin";
import { getDb as getWebDb } from "./client";

export type Firestore = AdminFirestore | WebFirestore;
type WebFirestore = ReturnType<typeof getWebDb>;

export type CollectionReference =
  | AdminCollectionReference
  | WebCollectionReference;

export type DocumentReference =
  | AdminDocumentReference
  | WebDocumentReference;

export interface SnapshotLike {
  id: string;
  exists: () => boolean;
  data: () => unknown;
}

export interface TransactionLike {
  get(reference: DocumentReference): Promise<SnapshotLike>;
  set(reference: DocumentReference, data: Record<string, unknown>): void;
  delete(reference: DocumentReference): void;
}

function isAdminFirestore(db: Firestore): db is AdminFirestore {
  return typeof (db as { collection?: unknown }).collection === "function";
}

function isAdminDocumentReference(
  reference: DocumentReference,
): reference is AdminDocumentReference {
  return (
    typeof (reference as { get?: unknown }).get === "function" &&
    typeof (reference as { path?: unknown }).path === "string"
  );
}

function isAdminCollectionReference(
  reference: CollectionReference,
): reference is AdminCollectionReference {
  return (
    typeof (reference as { get?: unknown }).get === "function" &&
    typeof (reference as { path?: unknown }).path === "string"
  );
}

function wrapAdminSnapshot(snapshot: AdminDocumentSnapshot): SnapshotLike {
  return {
    id: snapshot.id,
    exists: () => snapshot.exists,
    data: () => snapshot.data(),
  };
}

/**
 * Returns the Firestore database used by server repositories. Production always
 * uses the Admin SDK with service account credentials and fails closed when they
 * are absent. Local development may fall back to the original web SDK config
 * while the operator has not yet added Admin credentials.
 */
export function getDb(): Firestore {
  if (hasFirebaseAdminCredentials()) {
    return getAdminDb();
  }
  if (process.env.NODE_ENV === "production") {
    return getAdminDb();
  }
  return getWebDb();
}

export function collection(
  db: Firestore,
  name: string,
): CollectionReference {
  return isAdminFirestore(db) ? db.collection(name) : webCollection(db, name);
}

export function doc(
  db: Firestore,
  name: string,
  id: string,
): DocumentReference {
  return isAdminFirestore(db) ? db.collection(name).doc(id) : webDoc(db, name, id);
}

export async function getDoc(
  reference: DocumentReference,
): Promise<SnapshotLike> {
  if (isAdminDocumentReference(reference)) {
    return wrapAdminSnapshot(await reference.get());
  }
  return webGetDoc(reference);
}

export async function getDocs(
  reference: CollectionReference,
): Promise<{ docs: SnapshotLike[]; size: number }> {
  if (isAdminCollectionReference(reference)) {
    const snapshot = await reference.get();
    const docs = snapshot.docs.map(wrapAdminSnapshot);
    return { docs, size: docs.length };
  }
  const snapshot = await webGetDocs(reference);
  const docs = snapshot.docs.map((entry) => ({
    id: entry.id,
    exists: () => entry.exists(),
    data: () => entry.data(),
  }));
  return { docs, size: snapshot.size };
}

export async function setDoc(
  reference: DocumentReference,
  data: Record<string, unknown>,
): Promise<void> {
  if (isAdminDocumentReference(reference)) {
    await reference.set(data as AdminDocumentData);
    return;
  }
  await webSetDoc(reference, data as WebDocumentData);
}

export function runTransaction<T>(
  db: Firestore,
  update: (transaction: TransactionLike) => Promise<T>,
): Promise<T> {
  if (isAdminFirestore(db)) {
    return db.runTransaction(async (transaction) => {
      const adapter: TransactionLike = {
        get: async (reference) => {
          if (!isAdminDocumentReference(reference)) {
            throw new Error("Transaction reference does not belong to the Admin SDK.");
          }
          return wrapAdminSnapshot(await transaction.get(reference));
        },
        set: (reference, data) => {
          if (!isAdminDocumentReference(reference)) {
            throw new Error("Transaction reference does not belong to the Admin SDK.");
          }
          transaction.set(reference, data as AdminDocumentData);
        },
        delete: (reference) => {
          if (!isAdminDocumentReference(reference)) {
            throw new Error("Transaction reference does not belong to the Admin SDK.");
          }
          transaction.delete(reference);
        },
      };
      return update(adapter);
    });
  }
  return webRunTransaction(db, (transaction) =>
    update(transaction as unknown as TransactionLike),
  );
}
