import type { Person } from "../domain/person";

/**
 * Storage contract for people. The production implementation talks to
 * Firestore; tests use an in-memory implementation of the same contract.
 */
export interface PeopleRepository {
  list(): Promise<Person[]>;
  get(id: string): Promise<Person | null>;
  insert(person: Person): Promise<Person>;
  /** Atomically read, transform, and persist one person. Returns null if absent. */
  update(id: string, update: (person: Person) => Person): Promise<Person | null>;
  /** Deletes one person. Returns false if it did not exist. */
  remove(id: string): Promise<boolean>;
}

export class StoreError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "StoreError";
  }
}
