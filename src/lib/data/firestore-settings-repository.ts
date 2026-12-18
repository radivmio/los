import { doc, getDoc, setDoc, type Firestore } from "../firebase/firestore";
import {
  FEATURE_IDS,
  isFeatureId,
  orderFeatures,
  type FeatureId,
  type WorkspaceSettings,
} from "../domain/settings";
import { StoreError } from "./store-error";
import type { SettingsRepository } from "./settings-repository";

export const SETTINGS_COLLECTION = "settings";
export const WORKSPACE_SETTINGS_ID = "workspace";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function documentPath(): string {
  return `${SETTINGS_COLLECTION}/${WORKSPACE_SETTINGS_ID}`;
}

/**
 * Converts the workspace settings document into WorkspaceSettings. Throws
 * StoreError when the document does not match the expected shape so broken
 * configuration fails loudly instead of silently restoring archived features.
 */
export function parseSettingsDocument(id: string, data: unknown): WorkspaceSettings {
  if (typeof id !== "string" || id.trim().length === 0 || !isRecord(data)) {
    throw new StoreError("Unexpected settings document: expected an object.");
  }
  const { hiddenFeatures, featureOrder, updatedAt } = data;
  if (
    !Array.isArray(hiddenFeatures) ||
    !hiddenFeatures.every((entry) => typeof entry === "string") ||
    !hiddenFeatures.every((entry) => isFeatureId(entry)) ||
    (featureOrder !== undefined &&
      (!Array.isArray(featureOrder) ||
        !featureOrder.every((entry) => typeof entry === "string") ||
        !featureOrder.every((entry) => isFeatureId(entry)))) ||
    (updatedAt !== null && typeof updatedAt !== "string")
  ) {
    throw new StoreError(
      `Unexpected document shape for ${documentPath()}: hiddenFeatures, featureOrder, or updatedAt is invalid.`,
    );
  }

  const normalized: FeatureId[] = [];
  for (const entry of hiddenFeatures as FeatureId[]) {
    if (!normalized.includes(entry)) {
      normalized.push(entry);
    }
  }

  const normalizedOrder =
    featureOrder === undefined
      ? [...FEATURE_IDS]
      : orderFeatures(featureOrder as FeatureId[]);

  return {
    hiddenFeatures: normalized,
    featureOrder: normalizedOrder,
    updatedAt: updatedAt ?? null,
  };
}

export function createFirestoreSettingsRepository(db: Firestore): SettingsRepository {
  const settingsRef = () => doc(db, SETTINGS_COLLECTION, WORKSPACE_SETTINGS_ID);

  return {
    async get() {
      const snapshot = await getDoc(settingsRef());
      return snapshot.exists()
        ? parseSettingsDocument(snapshot.id, snapshot.data())
        : null;
    },

    async save(settings) {
      const stored: WorkspaceSettings = {
        hiddenFeatures: [...settings.hiddenFeatures],
        featureOrder: [...settings.featureOrder],
        updatedAt: settings.updatedAt,
      };
      try {
        await setDoc(settingsRef(), {
          hiddenFeatures: stored.hiddenFeatures,
          featureOrder: stored.featureOrder,
          updatedAt: stored.updatedAt,
        });
      } catch (error) {
        throw new StoreError(
          `Could not save ${documentPath()}: ${(error as Error).message}`,
        );
      }
      return stored;
    },
  };
}
