import type { Firestore } from "firebase/firestore";
import { getDb } from "../firebase/client";
import { createFirestoreSiteRepository } from "./firestore-sites-repository";
import type { SiteRepository } from "./sites-repository";

let cachedDb: Firestore | null = null;
let cachedRepository: SiteRepository | null = null;

/** Returns the process-wide Firestore-backed sites repository. */
export function getSiteRepository(): SiteRepository {
  const db = getDb();
  if (cachedRepository === null || cachedDb !== db) {
    cachedDb = db;
    cachedRepository = createFirestoreSiteRepository(db);
  }
  return cachedRepository;
}
