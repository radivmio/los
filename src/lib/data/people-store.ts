import type { Firestore } from "firebase/firestore";
import { getDb } from "../firebase/client";
import { createFirestorePeopleRepository } from "./firestore-people-repository";
import type { PeopleRepository } from "./people-repository";

let cachedDb: Firestore | null = null;
let cachedRepository: PeopleRepository | null = null;

/** Returns the process-wide Firestore-backed people repository. */
export function getPeopleRepository(): PeopleRepository {
  const db = getDb();
  if (cachedRepository === null || cachedDb !== db) {
    cachedDb = db;
    cachedRepository = createFirestorePeopleRepository(db);
  }
  return cachedRepository;
}
