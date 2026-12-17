import type { Site } from "../domain/site";

/**
 * Storage contract for curated sites shown on the homepage. Production talks to
 * Firestore; tests use an in-memory implementation of the same contract.
 */
export interface SiteRepository {
  list(): Promise<Site[]>;
  get(id: string): Promise<Site | null>;
  insert(site: Site): Promise<Site>;
  /** Atomically read, transform, and persist one site. Returns null if absent. */
  update(id: string, update: (site: Site) => Site): Promise<Site | null>;
  /** Deletes one site. Returns false if it did not exist. */
  remove(id: string): Promise<boolean>;
}

export { StoreError } from "./store-error";
