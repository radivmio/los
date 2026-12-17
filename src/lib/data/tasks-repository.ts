import type { Task } from "../domain/task";

/**
 * Storage contract for tasks. The production implementation talks to
 * Firestore; tests use an in-memory implementation of the same contract.
 */
export interface TaskRepository {
  list(): Promise<Task[]>;
  get(id: string): Promise<Task | null>;
  insert(task: Task): Promise<Task>;
  /** Atomically read, transform, and persist one task. Returns null if absent. */
  update(id: string, update: (task: Task) => Task): Promise<Task | null>;
  /** Deletes one task. Returns false if it did not exist. */
  remove(id: string): Promise<boolean>;
}

export { StoreError } from "./store-error";
