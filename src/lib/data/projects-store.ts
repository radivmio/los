import type { Firestore } from "firebase/firestore";
import { getDb } from "../firebase/client";
import { createFirestoreProjectRepository } from "./firestore-projects-repository";
import type { ProjectRepository } from "./projects-repository";

let cachedDb: Firestore | null = null;
let cachedRepository: ProjectRepository | null = null;

/** Returns the process-wide Firestore-backed project repository. */
export function getProjectRepository(): ProjectRepository {
  const db = getDb();
  if (cachedRepository === null || cachedDb !== db) {
    cachedDb = db;
    cachedRepository = createFirestoreProjectRepository(db);
  }
  return cachedRepository;
}
