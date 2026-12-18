import type { SettingsRepository } from "@/lib/data/settings-repository";
import type { WorkspaceSettings } from "@/lib/domain/settings";

function cloneSettings(settings: WorkspaceSettings): WorkspaceSettings {
  return {
    hiddenFeatures: [...settings.hiddenFeatures],
    featureOrder: [...settings.featureOrder],
    updatedAt: settings.updatedAt,
  };
}

/** In-memory SettingsRepository used by service and API route tests. */
export function createInMemorySettingsRepository(
  seed: WorkspaceSettings | null = null,
): SettingsRepository {
  let stored: WorkspaceSettings | null = seed ? cloneSettings(seed) : null;

  return {
    async get() {
      return stored ? cloneSettings(stored) : null;
    },
    async save(settings) {
      stored = cloneSettings(settings);
      return cloneSettings(stored);
    },
  };
}
