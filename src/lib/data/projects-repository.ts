import type { Project } from "../domain/project";

/**
 * Storage contract for projects. The production implementation talks to
 * Firestore; tests use an in-memory implementation of the same contract.
 */
export interface ProjectRepository {
  list(): Promise<Project[]>;
  get(id: string): Promise<Project | null>;
  insert(project: Project): Promise<Project>;
  /** Atomically read, transform, and persist one project. Returns null if absent. */
  update(id: string, update: (project: Project) => Project): Promise<Project | null>;
  /** Deletes one project. Returns false if it did not exist. */
  remove(id: string): Promise<boolean>;
}

export { StoreError } from "./store-error";
