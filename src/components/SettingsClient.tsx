"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ApiError, updateSettingsRequest } from "@/lib/client/settings-api";
import {
  FEATURES,
  orderFeatures,
  type FeatureId,
  type WorkspaceSettings,
} from "@/lib/domain/settings";
import { formatDate } from "@/lib/format";

interface SettingsClientProps {
  initialSettings: WorkspaceSettings;
}

type PendingAction = { type: "toggle" | "move"; id: FeatureId } | null;

function isHidden(hiddenFeatures: FeatureId[], id: FeatureId): boolean {
  return hiddenFeatures.includes(id);
}

export function SettingsClient({ initialSettings }: SettingsClientProps) {
  const router = useRouter();
  const [settings, setSettings] = useState<WorkspaceSettings>(() => ({
    hiddenFeatures: [...initialSettings.hiddenFeatures],
    featureOrder: orderFeatures(initialSettings.featureOrder),
    updatedAt: initialSettings.updatedAt,
  }));
  const [pending, setPending] = useState<PendingAction>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const busy = pending !== null;
  const orderedFeatures = settings.featureOrder
    .map((id) => FEATURES.find((feature) => feature.id === id))
    .filter((feature): feature is (typeof FEATURES)[number] => feature !== undefined);

  async function persist(
    nextHiddenFeatures: FeatureId[],
    nextFeatureOrder: FeatureId[],
    action: PendingAction,
    message: string,
  ) {
    setPending(action);
    setStatusMessage(null);
    setFormError(null);
    try {
      const saved = await updateSettingsRequest({
        hiddenFeatures: nextHiddenFeatures,
        featureOrder: nextFeatureOrder,
      });
      setSettings({
        hiddenFeatures: [...saved.hiddenFeatures],
        featureOrder: orderFeatures(saved.featureOrder),
        updatedAt: saved.updatedAt,
      });
      setStatusMessage(message);
      router.refresh();
    } catch (error) {
      if (error instanceof ApiError) {
        setFormError(error.message);
      } else {
        setFormError("Could not save settings. Try again.");
      }
    } finally {
      setPending(null);
    }
  }

  async function toggleFeature(featureId: FeatureId) {
    if (busy) {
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

    await persist(
      nextHiddenFeatures,
      settings.featureOrder,
      { type: "toggle", id: featureId },
      currentlyHidden
        ? `${feature.name} restored to the sidebar.`
        : `${feature.name} archived. It is hidden from the sidebar but still reachable by URL.`,
    );
  }

  async function moveFeature(featureId: FeatureId, direction: -1 | 1) {
    if (busy) {
      return;
    }
    const feature = FEATURES.find((entry) => entry.id === featureId);
    if (!feature) {
      return;
    }
    const currentIndex = settings.featureOrder.indexOf(featureId);
    const targetIndex = currentIndex + direction;
    if (currentIndex === -1 || targetIndex < 0 || targetIndex >= settings.featureOrder.length) {
      return;
    }
    const nextFeatureOrder = [...settings.featureOrder];
    [nextFeatureOrder[currentIndex], nextFeatureOrder[targetIndex]] = [
      nextFeatureOrder[targetIndex],
      nextFeatureOrder[currentIndex],
    ];

    await persist(
      settings.hiddenFeatures,
      nextFeatureOrder,
      { type: "move", id: featureId },
      `${feature.name} moved ${direction === -1 ? "up" : "down"} to position ${
        targetIndex + 1
      }.`,
    );
  }

  return (
    <div className="page">
      <header className="page-header">
        <div className="page-header__text">
          <p className="eyebrow">Settings</p>
          <h1>Workspace</h1>
          <p className="page-subtitle">
            Reorder features to match how you work, or archive the ones you do not need right
            now. Archived features disappear from the sidebar, but their pages and data stay
            intact so you can restore them later.
          </p>
        </div>
      </header>

      <section className="card settings-panel" aria-labelledby="settings-features-heading">
        <p className="eyebrow">Features</p>
        <h2 id="settings-features-heading">Sidebar order</h2>
        <p className="card-subtitle">
          Move features up or down to set their sidebar position. Settings stays available and
          always sits last. Archiving never deletes data.
        </p>

        {formError && (
          <p className="form-alert settings-alert" role="alert">
            {formError}
          </p>
        )}

        <ul className="settings-list" aria-label="Features">
          {orderedFeatures.map((feature, index) => {
            const archived = isHidden(settings.hiddenFeatures, feature.id);
            const toggling = pending?.type === "toggle" && pending.id === feature.id;
            const atTop = index === 0;
            const atBottom = index === orderedFeatures.length - 1;
            return (
              <li key={feature.id} className="settings-row">
                <div className="settings-row__text">
                  <div className="settings-row__title">
                    <span className="settings-row__position" aria-hidden="true">
                      {index + 1}
                    </span>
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
                <div className="settings-row__actions">
                  <div className="settings-row__move" role="group" aria-label={`Reorder ${feature.name}`}>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm settings-move"
                      onClick={() => moveFeature(feature.id, -1)}
                      disabled={busy || atTop}
                      aria-label={`Move ${feature.name} up`}
                    >
                      <span aria-hidden="true">↑</span>
                      <span className="settings-move__label">Up</span>
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm settings-move"
                      onClick={() => moveFeature(feature.id, 1)}
                      disabled={busy || atBottom}
                      aria-label={`Move ${feature.name} down`}
                    >
                      <span aria-hidden="true">↓</span>
                      <span className="settings-move__label">Down</span>
                    </button>
                  </div>
                  <button
                    type="button"
                    className={`btn ${archived ? "btn-primary" : "btn-ghost"}`}
                    onClick={() => toggleFeature(feature.id)}
                    disabled={busy}
                    aria-label={archived ? `Restore ${feature.name}` : `Archive ${feature.name}`}
                  >
                    {toggling
                      ? archived
                        ? "Restoring…"
                        : "Archiving…"
                      : archived
                        ? "Restore"
                        : "Archive"}
                  </button>
                </div>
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
