"use client";

import { useCallback, useEffect, useState } from "react";
import { checkUpdatesRequest } from "@/lib/client/updates-api";
import type { UpdateCheckResult } from "@/lib/domain/version";
import { formatDateTime } from "@/lib/format";

function chipMeta(result: UpdateCheckResult): { label: string; className: string } {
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

function StatusBody({ result }: { result: UpdateCheckResult }) {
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

/**
 * Settings panel that compares the running build with the newest GitHub
 * release. Checks once on mount and again whenever the button is pressed.
 */
export function UpdatePanel() {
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

  const chip = result ? chipMeta(result) : null;

  return (
    <section
      className="card settings-panel update-panel"
      aria-labelledby="update-panel-heading"
      aria-busy={checking}
    >
      <p className="eyebrow">Desktop app</p>
      <div className="update-panel__head">
        <h2 id="update-panel-heading">Updates</h2>
        {chip && <span className={`status-chip ${chip.className}`}>{chip.label}</span>}
      </div>
      <p className="card-subtitle">
        LifeOS compares the running version with the latest release published on GitHub.
      </p>

      <div className="update-panel__body" role="status" aria-live="polite">
        {result ? (
          <StatusBody result={result} />
        ) : checking ? (
          <p className="update-panel__status">Checking GitHub for the latest release…</p>
        ) : null}
      </div>

      {error && (
        <p className="form-alert" role="alert">
          {error}
        </p>
      )}

      <div className="update-panel__actions">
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
      </div>

      {result && (
        <p className="settings-meta">Last checked {formatDateTime(result.checkedAt)}</p>
      )}
    </section>
  );
}
