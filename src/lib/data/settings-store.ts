import type { Firestore } from "firebase/firestore";
import { getDb } from "../firebase/client";
import { createFirestoreSettingsRepository } from "./firestore-settings-repository";
import type { SettingsRepository } from "./settings-repository";

let cachedDb: Firestore | null = null;
let cachedRepository: SettingsRepository | null = null;

/** Returns the process-wide Firestore-backed settings repository. */
export function getSettingsRepository(): SettingsRepository {
  const db = getDb();
  if (cachedRepository === null || cachedDb !== db) {
    cachedDb = db;
    cachedRepository = createFirestoreSettingsRepository(db);
  }
  return cachedRepository;
}
