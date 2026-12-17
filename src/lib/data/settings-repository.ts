import type { WorkspaceSettings } from "../domain/settings";

/**
 * Storage contract for workspace settings. Production uses one Firestore
 * document; tests use an in-memory implementation of the same contract.
 */
export interface SettingsRepository {
  get(): Promise<WorkspaceSettings | null>;
  save(settings: WorkspaceSettings): Promise<WorkspaceSettings>;
}

export { StoreError } from "./store-error";
