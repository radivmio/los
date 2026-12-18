import type { SettingsRepository } from "../data/settings-repository";
import { getSettingsRepository } from "../data/settings-store";
import {
  DEFAULT_WORKSPACE_SETTINGS,
  parseWorkspaceSettingsDraft,
  type WorkspaceSettings,
} from "../domain/settings";

function cloneSettings(settings: WorkspaceSettings): WorkspaceSettings {
  return {
    hiddenFeatures: [...settings.hiddenFeatures],
    featureOrder: [...settings.featureOrder],
    updatedAt: settings.updatedAt,
  };
}

export async function getWorkspaceSettings(
  repository: SettingsRepository = getSettingsRepository(),
): Promise<WorkspaceSettings> {
  const stored = await repository.get();
  if (!stored) {
    return cloneSettings(DEFAULT_WORKSPACE_SETTINGS);
  }
  return cloneSettings(stored);
}

export async function saveWorkspaceSettings(
  input: unknown,
  now: Date = new Date(),
  repository: SettingsRepository = getSettingsRepository(),
): Promise<WorkspaceSettings> {
  const draft = parseWorkspaceSettingsDraft(input);
  return repository.save({
    hiddenFeatures: [...draft.hiddenFeatures],
    featureOrder: [...draft.featureOrder],
    updatedAt: now.toISOString(),
  });
}
