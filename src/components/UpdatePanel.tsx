"use client";

import { useCallback, useEffect, useState } from "react";
import { checkUpdatesRequest } from "@/lib/client/updates-api";
import type { UpdateCheckResult } from "@/lib/domain/version";
import { formatDateTime } from "@/lib/format";
import type { DesktopUpdateState } from "../../electron/lib/update-controller";

type PanelMode = "detecting" | "web" | "desktop";

function webChipMeta(result: UpdateCheckResult): { label: string; className: string } {
  switch (result.status) {
    case "update-available":
      return { label: "Update available", className: "status-chip--outdated" };
    case "up-to-date":
      return { label: "Up to date", className: "status-chip--visible" };
    case "no-release":
      return { label: "No release yet", className: "status-chip--archived" };
    case "error":
      return { label: "Check failed", className: "status-chip--archived" };
  }
}

function WebStatusBody({ result }: { result: UpdateCheckResult }) {
  switch (result.status) {
    case "update-available":
      return (
        <>
          <p className="update-panel__status">
            Version <strong>v{result.latestVersion}</strong> is available. You are running v
            {result.currentVersion}.
          </p>
          {result.notes.length > 0 && (
            <p className="update-panel__notes">{result.notes}</p>
          )}
        </>
      );
    case "up-to-date":
      return (
        <p className="update-panel__status">
          {result.latestVersion === result.currentVersion
            ? `You are on the latest release (v${result.currentVersion}).`
            : `You are running v${result.currentVersion}, ahead of the latest published release (v${result.latestVersion}).`}
        </p>
      );
    case "no-release":
      return (
        <p className="update-panel__status">
          You are running v{result.currentVersion}. No release has been published on GitHub yet.
        </p>
      );
    case "error":
      return (
        <p className="update-panel__status">
          Could not check for updates. {result.message} You are running v{result.currentVersion}.
        </p>
      );
  }
}

interface UpdateShellProps {
  busy: boolean;
  chip?: { label: string; className: string } | null;
  subtitle: string;
  children: React.ReactNode;
  actions: React.ReactNode;
  meta?: React.ReactNode;
}

function UpdateShell({ busy, chip, subtitle, children, actions, meta }: UpdateShellProps) {
  return (
    <section
      className="card settings-panel update-panel"
      aria-labelledby="update-panel-heading"
      aria-busy={busy}
    >
      <p className="eyebrow">Desktop app</p>
      <div className="update-panel__head">
        <h2 id="update-panel-heading">Updates</h2>
        {chip && <span className={`status-chip ${chip.className}`}>{chip.label}</span>}
      </div>
      <p className="card-subtitle">{subtitle}</p>
      <div className="update-panel__body" role="status" aria-live="polite">
        {children}
      </div>
      <div className="update-panel__actions">{actions}</div>
      {meta}
    </section>
  );
}

/** Web fallback: compares with the GitHub release API on the local server. */
function WebUpdatePanel() {
  const [result, setResult] = useState<UpdateCheckResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [checking, setChecking] = useState(true);

  const check = useCallback(async () => {
    setChecking(true);
    setError(null);
    try {
      setResult(await checkUpdatesRequest());
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The update check failed.");
    } finally {
      setChecking(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    checkUpdatesRequest()
      .then((next) => {
        if (!cancelled) {
          setResult(next);
        }
      })
      .catch((cause: unknown) => {
        if (!cancelled) {
          setError(cause instanceof Error ? cause.message : "The update check failed.");
        }
      })
      .finally(() => {
        if (!cancelled) {
          setChecking(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <UpdateShell
      busy={checking}
      chip={result ? webChipMeta(result) : null}
      subtitle="LifeOS compares the running version with the latest release published on GitHub."
      actions={
        <>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => void check()}
            disabled={checking}
          >
            {checking ? "Checking…" : "Check for updates"}
          </button>
          {result?.status === "update-available" && (
            <a
              className="btn btn-primary"
              href={result.releaseUrl}
              target="_blank"
              rel="noreferrer noopener"
            >
              Open release on GitHub
            </a>
          )}
        </>
      }
      meta={
        result ? <p className="settings-meta">Last checked {formatDateTime(result.checkedAt)}</p> : null
      }
    >
      {result ? (
        <WebStatusBody result={result} />
      ) : checking ? (
        <p className="update-panel__status">Checking GitHub for the latest release…</p>
      ) : null}
      {error && (
        <p className="form-alert" role="alert">
          {error}
        </p>
      )}
    </UpdateShell>
  );
}

function desktopChipMeta(
  state: DesktopUpdateState,
): { label: string; className: string } | null {
  switch (state.status) {
    case "available":
    case "downloading":
      return { label: "Update available", className: "status-chip--outdated" };
    case "downloaded":
      return { label: "Ready to install", className: "status-chip--outdated" };
    case "not-available":
      return { label: "Up to date", className: "status-chip--visible" };
    case "error":
      return { label: "Check failed", className: "status-chip--archived" };
    default:
      return null;
  }
}

function DesktopStatusBody({ state }: { state: DesktopUpdateState }) {
  switch (state.status) {
    case "idle":
      return (
        <p className="update-panel__status">
          Automatic checks are on. LifeOS checks at launch and every six hours.
        </p>
      );
    case "checking":
      return <p className="update-panel__status">Checking GitHub for the latest release…</p>;
    case "available":
      return (
        <p className="update-panel__status">
          Version <strong>v{state.latestVersion}</strong> is available. Starting the download…
        </p>
      );
    case "downloading":
      return (
        <>
          <p className="update-panel__status">
            Downloading v{state.latestVersion}… {state.progressPercent ?? 0}%
          </p>
          <progress
            className="update-panel__progress"
            max={100}
            value={state.progressPercent ?? 0}
            aria-label="Update download progress"
          />
        </>
      );
    case "downloaded":
      return (
        <p className="update-panel__status">
          Version <strong>v{state.latestVersion}</strong> is ready. Restart LifeOS to finish
          installing it.
        </p>
      );
    case "not-available":
      return (
        <p className="update-panel__status">
          You are on the latest version (v{state.currentVersion}).
        </p>
      );
    case "error":
      return (
        <p className="update-panel__status">
          Could not check for updates. {state.message} You are running v{state.currentVersion}.
        </p>
      );
    case "unsupported":
      return null;
  }
}

/** Desktop panel backed by electron-updater through the preload bridge. */
function DesktopUpdatePanel({
  state,
  onState,
}: {
  state: DesktopUpdateState;
  onState: (state: DesktopUpdateState) => void;
}) {
  const [pending, setPending] = useState(false);
  const updater = window.lifeos?.updater;
  const busy = pending || state.status === "checking" || state.status === "downloading";

  const check = async (): Promise<void> => {
    if (!updater) {
      return;
    }
    setPending(true);
    try {
      onState(await updater.check());
    } finally {
      setPending(false);
    }
  };

  return (
    <UpdateShell
      busy={busy}
      chip={desktopChipMeta(state)}
      subtitle="LifeOS downloads new releases in the background and installs them when you restart."
      actions={
        <>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => void check()}
            disabled={busy}
          >
            {state.status === "checking" ? "Checking…" : "Check for updates"}
          </button>
          {state.status === "downloaded" && (
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => updater?.install()}
            >
              Restart and install
            </button>
          )}
        </>
      }
      meta={
        state.checkedAt ? (
          <p className="settings-meta">Last checked {formatDateTime(state.checkedAt)}</p>
        ) : null
      }
    >
      <DesktopStatusBody state={state} />
    </UpdateShell>
  );
}

/**
 * Settings panel for update checks. In the packaged desktop app it drives
 * electron-updater through the preload bridge; in a browser it falls back to
 * the GitHub release check served by `/api/updates`.
 */
export function UpdatePanel() {
  const [mode, setMode] = useState<PanelMode>("detecting");
  const [desktopState, setDesktopState] = useState<DesktopUpdateState | null>(null);

  useEffect(() => {
    let cancelled = false;
    const updater = window.lifeos?.updater;
    if (!updater) {
      queueMicrotask(() => {
        if (!cancelled) {
          setMode("web");
        }
      });
      return () => {
        cancelled = true;
      };
    }

    const unsubscribe = updater.onState((next) => {
      if (cancelled) {
        return;
      }
      setDesktopState(next);
      if (next.status !== "unsupported") {
        setMode("desktop");
      }
    });

    updater
      .getState()
      .then((next) => {
        if (cancelled) {
          return;
        }
        if (next.status === "unsupported") {
          setMode("web");
          return;
        }
        setDesktopState(next);
        setMode("desktop");
      })
      .catch(() => {
        if (!cancelled) {
          setMode("web");
        }
      });

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, []);

  if (mode === "desktop" && desktopState) {
    return <DesktopUpdatePanel state={desktopState} onState={setDesktopState} />;
  }

  if (mode === "web") {
    return <WebUpdatePanel />;
  }

  return (
    <UpdateShell
      busy
      subtitle="LifeOS compares the running version with the latest release published on GitHub."
      actions={null}
    >
      <p className="update-panel__status">Looking for the desktop updater…</p>
    </UpdateShell>
  );
}
