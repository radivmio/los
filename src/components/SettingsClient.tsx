"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ApiError, updateSettingsRequest } from "@/lib/client/settings-api";
import {
  FEATURES,
  type FeatureId,
  type WorkspaceSettings,
} from "@/lib/domain/settings";
import { formatDate } from "@/lib/format";

interface SettingsClientProps {
  initialSettings: WorkspaceSettings;
}

function isHidden(hiddenFeatures: FeatureId[], id: FeatureId): boolean {
  return hiddenFeatures.includes(id);
}

export function SettingsClient({ initialSettings }: SettingsClientProps) {
  const router = useRouter();
  const [settings, setSettings] = useState<WorkspaceSettings>(() => ({
    hiddenFeatures: [...initialSettings.hiddenFeatures],
    updatedAt: initialSettings.updatedAt,
  }));
  const [pendingFeatureId, setPendingFeatureId] = useState<FeatureId | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  async function toggleFeature(featureId: FeatureId) {
    if (pendingFeatureId !== null) {
      return;
    }
    const feature = FEATURES.find((entry) => entry.id === featureId);
    if (!feature) {
      return;
    }
    const currentlyHidden = isHidden(settings.hiddenFeatures, featureId);
    const nextHiddenFeatures: FeatureId[] = currentlyHidden
      ? settings.hiddenFeatures.filter((id) => id !== featureId)
      : [...settings.hiddenFeatures, featureId];

    setPendingFeatureId(featureId);
    setStatusMessage(null);
    setFormError(null);
    try {
      const saved = await updateSettingsRequest({ hiddenFeatures: nextHiddenFeatures });
      setSettings({
        hiddenFeatures: [...saved.hiddenFeatures],
        updatedAt: saved.updatedAt,
      });
      setStatusMessage(
        currentlyHidden
          ? `${feature.name} restored to the sidebar.`
          : `${feature.name} archived. It is hidden from the sidebar but still reachable by URL.`,
      );
      router.refresh();
    } catch (error) {
      if (error instanceof ApiError) {
        setFormError(error.message);
      } else {
        setFormError("Could not save settings. Try again.");
      }
    } finally {
      setPendingFeatureId(null);
    }
  }

  return (
    <div className="page">
      <header className="page-header">
        <div className="page-header__text">
          <p className="eyebrow">Settings</p>
          <h1>Workspace</h1>
          <p className="page-subtitle">
            Archive features you do not need right now. Archived features disappear from
            the sidebar, but their pages and data stay intact so you can restore them later.
          </p>
        </div>
      </header>

      <section className="card settings-panel" aria-labelledby="settings-features-heading">
        <p className="eyebrow">Features</p>
        <h2 id="settings-features-heading">Visible features</h2>
        <p className="card-subtitle">
          Settings stays available at all times. Archiving never deletes data.
        </p>

        {formError && (
          <p className="form-alert settings-alert" role="alert">
            {formError}
          </p>
        )}

        <ul className="settings-list" aria-label="Features">
          {FEATURES.map((feature) => {
            const archived = isHidden(settings.hiddenFeatures, feature.id);
            const pending = pendingFeatureId === feature.id;
            return (
              <li key={feature.id} className="settings-row">
                <div className="settings-row__text">
                  <div className="settings-row__title">
                    <h3>{feature.name}</h3>
                    <span
                      className={`status-chip ${
                        archived ? "status-chip--archived" : "status-chip--visible"
                      }`}
                    >
                      {archived ? "Archived" : "Visible"}
                    </span>
                  </div>
                  <p className="settings-row__description">{feature.description}</p>
                  <p className="settings-row__path">
                    <code>{feature.href}</code>
                  </p>
                </div>
                <button
                  type="button"
                  className={`btn ${archived ? "btn-primary" : "btn-ghost"}`}
                  onClick={() => toggleFeature(feature.id)}
                  disabled={pendingFeatureId !== null}
                  aria-label={archived ? `Restore ${feature.name}` : `Archive ${feature.name}`}
                >
                  {pending ? (archived ? "Restoring…" : "Archiving…") : archived ? "Restore" : "Archive"}
                </button>
              </li>
            );
          })}
        </ul>

        <p className="form-status" role="status" aria-live="polite">
          {statusMessage}
        </p>
        {settings.updatedAt && (
          <p className="settings-meta">Last saved {formatDate(settings.updatedAt)}</p>
        )}
      </section>
    </div>
  );
}
