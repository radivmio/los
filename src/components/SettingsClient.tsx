"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, type DragEvent, type KeyboardEvent, type PointerEvent } from "react";
import { ApiError, updateSettingsRequest } from "@/lib/client/settings-api";
import {
  FEATURES,
  orderFeatures,
  type FeatureId,
  type WorkspaceSettings,
} from "@/lib/domain/settings";
import { formatDate } from "@/lib/format";
import { useWorkspaceSettings } from "./WorkspaceSettingsProvider";

interface SettingsClientProps {
  initialSettings: WorkspaceSettings;
  children?: React.ReactNode;
}

type PendingAction = { type: "toggle" | "reorder"; id: FeatureId } | null;

function isHidden(hiddenFeatures: FeatureId[], id: FeatureId): boolean {
  return hiddenFeatures.includes(id);
}

export function SettingsClient({ initialSettings, children }: SettingsClientProps) {
  const router = useRouter();
  const workspaceSettings = useWorkspaceSettings();
  const [settings, setSettings] = useState<WorkspaceSettings>(() => ({
    hiddenFeatures: [...initialSettings.hiddenFeatures],
    featureOrder: orderFeatures(initialSettings.featureOrder),
    updatedAt: initialSettings.updatedAt,
  }));
  const [pending, setPending] = useState<PendingAction>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [draggingId, setDraggingId] = useState<FeatureId | null>(null);
  const [overId, setOverId] = useState<FeatureId | null>(null);
  const draggingIdRef = useRef<FeatureId | null>(null);
  const touchDrag = useRef<{ id: FeatureId; pointerId: number } | null>(null);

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
      workspaceSettings?.applySettings({
        hiddenFeatures: saved.hiddenFeatures,
        featureOrder: saved.featureOrder,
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

  function clearDrag() {
    touchDrag.current = null;
    draggingIdRef.current = null;
    setDraggingId(null);
    setOverId(null);
  }

  function reorderFeature(sourceId: FeatureId, targetId: FeatureId) {
    if (busy || sourceId === targetId) {
      return;
    }
    const sourceIndex = settings.featureOrder.indexOf(sourceId);
    const targetIndex = settings.featureOrder.indexOf(targetId);
    const feature = FEATURES.find((entry) => entry.id === sourceId);
    if (!feature || sourceIndex === -1 || targetIndex === -1) {
      return;
    }
    const nextFeatureOrder = [...settings.featureOrder];
    nextFeatureOrder.splice(sourceIndex, 1);
    nextFeatureOrder.splice(targetIndex, 0, sourceId);

    void persist(
      settings.hiddenFeatures,
      nextFeatureOrder,
      { type: "reorder", id: sourceId },
      `${feature.name} moved to position ${targetIndex + 1}.`,
    );
  }

  function moveFeatureByStep(featureId: FeatureId, direction: -1 | 1) {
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
    nextFeatureOrder.splice(currentIndex, 1);
    nextFeatureOrder.splice(targetIndex, 0, featureId);

    void persist(
      settings.hiddenFeatures,
      nextFeatureOrder,
      { type: "reorder", id: featureId },
      `${feature.name} moved to position ${targetIndex + 1}.`,
    );
  }

  function handleDragStart(event: DragEvent<HTMLButtonElement>, featureId: FeatureId) {
    if (busy) {
      event.preventDefault();
      return;
    }
    draggingIdRef.current = featureId;
    setDraggingId(featureId);
    setOverId(null);
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/plain", featureId);
  }

  function handleDragOver(event: DragEvent<HTMLLIElement>, featureId: FeatureId) {
    if (busy || draggingIdRef.current === null) {
      return;
    }
    event.preventDefault();
    event.dataTransfer.dropEffect = "move";
    if (overId !== featureId) {
      setOverId(featureId);
    }
  }

  function handleDrop(event: DragEvent<HTMLLIElement>, targetId: FeatureId) {
    event.preventDefault();
    const transferred = event.dataTransfer.getData("text/plain");
    const sourceId =
      draggingIdRef.current ?? (transferred ? (transferred as FeatureId) : null);
    clearDrag();
    if (sourceId && sourceId !== targetId) {
      reorderFeature(sourceId, targetId);
    }
  }

  function handlePointerDown(event: PointerEvent<HTMLButtonElement>, featureId: FeatureId) {
    if (busy || event.pointerType === "mouse") {
      return;
    }
    touchDrag.current = { id: featureId, pointerId: event.pointerId };
    draggingIdRef.current = featureId;
    setDraggingId(featureId);
    setOverId(null);
    try {
      event.currentTarget.setPointerCapture?.(event.pointerId);
    } catch {
      // Synthetic events and jsdom have no active pointer to capture.
    }
  }

  function handlePointerMove(event: PointerEvent<HTMLButtonElement>) {
    const active = touchDrag.current;
    if (!active || active.pointerId !== event.pointerId) {
      return;
    }
    const target = document
      .elementFromPoint?.(event.clientX, event.clientY)
      ?.closest<HTMLElement>("[data-feature-id]");
    const targetId = target?.dataset.featureId as FeatureId | undefined;
    if (targetId && targetId !== active.id && overId !== targetId) {
      setOverId(targetId);
    }
  }

  function handlePointerUp(event: PointerEvent<HTMLButtonElement>) {
    const active = touchDrag.current;
    if (!active || active.pointerId !== event.pointerId) {
      return;
    }
    const target = document
      .elementFromPoint?.(event.clientX, event.clientY)
      ?.closest<HTMLElement>("[data-feature-id]");
    const targetId = target?.dataset.featureId as FeatureId | undefined;
    clearDrag();
    if (targetId && targetId !== active.id) {
      reorderFeature(active.id, targetId);
    }
  }

  function handlePointerCancel(event: PointerEvent<HTMLButtonElement>) {
    // Native mouse drags fire pointercancel right after dragstart; only the
    // touch pointer fallback should clear drag state here.
    const active = touchDrag.current;
    if (!active || active.pointerId !== event.pointerId) {
      return;
    }
    clearDrag();
  }

  function handleKeyDown(event: KeyboardEvent<HTMLButtonElement>, featureId: FeatureId) {
    if (event.key === "ArrowUp") {
      event.preventDefault();
      moveFeatureByStep(featureId, -1);
    } else if (event.key === "ArrowDown") {
      event.preventDefault();
      moveFeatureByStep(featureId, 1);
    } else if (event.key === "Escape") {
      clearDrag();
    }
  }

  return (
    <div className="page">
      <header className="page-header">
        <div className="page-header__text">
          <p className="eyebrow">Settings</p>
          <h1>Workspace</h1>
          <p className="page-subtitle">
            Drag features into the order you want them on the sidebar, or archive the ones
            you do not need right now. Archived features disappear from the sidebar, but
            their pages and data stay intact so you can restore them later.
          </p>
        </div>
      </header>

      <section className="card settings-panel" aria-labelledby="settings-features-heading">
        <p className="eyebrow">Features</p>
        <h2 id="settings-features-heading">Sidebar order</h2>
        <p className="card-subtitle">
          Grab the dotted handle and drag a feature to its new spot. Keyboard users can
          focus the handle and press the arrow keys. Settings stays available and always
          sits last. Archiving never deletes data.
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
            const dragging = draggingId === feature.id;
            const dropTarget = overId === feature.id && draggingId !== feature.id;
            return (
              <li
                key={feature.id}
                className={`settings-row${dragging ? " settings-row--dragging" : ""}${
                  dropTarget ? " settings-row--drop-target" : ""
                }`}
                data-feature-id={feature.id}
                onDragOver={(event) => handleDragOver(event, feature.id)}
                onDrop={(event) => handleDrop(event, feature.id)}
              >
                <div className="settings-row__main">
                  <button
                    type="button"
                    className="settings-row__handle"
                    draggable={!busy}
                    disabled={busy}
                    onDragStart={(event) => handleDragStart(event, feature.id)}
                    onDragEnd={clearDrag}
                    onPointerDown={(event) => handlePointerDown(event, feature.id)}
                    onPointerMove={handlePointerMove}
                    onPointerUp={handlePointerUp}
                    onPointerCancel={handlePointerCancel}
                    onKeyDown={(event) => handleKeyDown(event, feature.id)}
                    aria-label={`Reorder ${feature.name}. Drag, or press Arrow Up or Arrow Down.`}
                    title="Drag to reorder"
                  >
                    <svg
                      viewBox="0 0 16 20"
                      width="16"
                      height="20"
                      fill="currentColor"
                      aria-hidden="true"
                    >
                      <circle cx="5" cy="4" r="1.6" />
                      <circle cx="11" cy="4" r="1.6" />
                      <circle cx="5" cy="10" r="1.6" />
                      <circle cx="11" cy="10" r="1.6" />
                      <circle cx="5" cy="16" r="1.6" />
                      <circle cx="11" cy="16" r="1.6" />
                    </svg>
                  </button>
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
                </div>
                <div className="settings-row__actions">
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
      {children}
    </div>
  );
}
