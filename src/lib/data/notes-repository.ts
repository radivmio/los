import type { StickyNote } from "../domain/note";

/**
 * Storage contract for sticky notes. Production talks to Firestore; tests use
 * an in-memory implementation of the same contract.
 */
export interface NoteRepository {
  list(): Promise<StickyNote[]>;
  get(id: string): Promise<StickyNote | null>;
  insert(note: StickyNote): Promise<StickyNote>;
  /** Atomically read, transform, and persist one note. Returns null if absent. */
  update(id: string, update: (note: StickyNote) => StickyNote): Promise<StickyNote | null>;
  /** Deletes one note. Returns false if it did not exist. */
  remove(id: string): Promise<boolean>;
}

export { StoreError } from "./store-error";
