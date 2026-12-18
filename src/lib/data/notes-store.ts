import type { Firestore } from "firebase/firestore";
import { getDb } from "../firebase/client";
import { createFirestoreNoteRepository } from "./firestore-notes-repository";
import type { NoteRepository } from "./notes-repository";

let cachedDb: Firestore | null = null;
let cachedRepository: NoteRepository | null = null;

/** Returns the process-wide Firestore-backed sticky note repository. */
export function getNoteRepository(): NoteRepository {
  const db = getDb();
  if (cachedRepository === null || cachedDb !== db) {
    cachedDb = db;
    cachedRepository = createFirestoreNoteRepository(db);
  }
  return cachedRepository;
}
