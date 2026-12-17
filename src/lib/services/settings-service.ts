import type { SettingsRepository } from "../data/settings-repository";
import { getSettingsRepository } from "../data/settings-store";
import {
  parseWorkspaceSettingsDraft,
  type WorkspaceSettings,
} from "../domain/settings";

export async function getWorkspaceSettings(
  repository: SettingsRepository = getSettingsRepository(),
): Promise<WorkspaceSettings> {
  const stored = await repository.get();
  if (!stored) {
    return { hiddenFeatures: [], updatedAt: null };
  }
  return {
    hiddenFeatures: [...stored.hiddenFeatures],
    updatedAt: stored.updatedAt,
  };
}

export async function saveWorkspaceSettings(
  input: unknown,
  now: Date = new Date(),
  repository: SettingsRepository = getSettingsRepository(),
): Promise<WorkspaceSettings> {
  const draft = parseWorkspaceSettingsDraft(input);
  return repository.save({
    hiddenFeatures: [...draft.hiddenFeatures],
    updatedAt: now.toISOString(),
  });
}
