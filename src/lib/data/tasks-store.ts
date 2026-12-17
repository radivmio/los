import type { Firestore } from "firebase/firestore";
import { getDb } from "../firebase/client";
import { createFirestoreTaskRepository } from "./firestore-tasks-repository";
import type { TaskRepository } from "./tasks-repository";

let cachedDb: Firestore | null = null;
let cachedRepository: TaskRepository | null = null;

/** Returns the process-wide Firestore-backed task repository. */
export function getTaskRepository(): TaskRepository {
  const db = getDb();
  if (cachedRepository === null || cachedDb !== db) {
    cachedDb = db;
    cachedRepository = createFirestoreTaskRepository(db);
  }
  return cachedRepository;
}
