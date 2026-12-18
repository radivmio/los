/**
 * State machine for the desktop auto-updater.
 *
 * The Electron main process owns `electron-updater`; the renderer only sees
 * the serializable state below through the preload bridge. Keeping the reducer
 * pure makes the event wiring testable without launching Electron.
 */

export type DesktopUpdateStatus =
  | "unsupported"
  | "idle"
  | "checking"
  | "available"
  | "downloading"
  | "downloaded"
  | "not-available"
  | "error";

export interface DesktopUpdateState {
  status: DesktopUpdateStatus;
  currentVersion: string;
  latestVersion: string | null;
  progressPercent: number | null;
  message: string | null;
  checkedAt: string | null;
}

export type UpdaterEvent =
  | { type: "checking"; at: string }
  | { type: "available"; version: string; at: string }
  | { type: "not-available"; version: string; at: string }
  | { type: "download-progress"; percent: number }
  | { type: "downloaded"; version: string; at: string }
  | { type: "error"; message: string; at: string };

/** Initial state for a build where the auto-updater is not available. */
export function unsupportedUpdateState(currentVersion: string): DesktopUpdateState {
  return {
    status: "unsupported",
    currentVersion,
    latestVersion: null,
    progressPercent: null,
    message: null,
    checkedAt: null,
  };
}

/** Initial state before the first automatic check finishes. */
export function initialUpdateState(currentVersion: string): DesktopUpdateState {
  return {
    status: "idle",
    currentVersion,
    latestVersion: null,
    progressPercent: null,
    message: null,
    checkedAt: null,
  };
}

function clampPercent(value: number): number {
  if (!Number.isFinite(value)) {
    return 0;
  }
  return Math.min(100, Math.max(0, Math.round(value)));
}

/** Folds one updater event into the previous state. */
export function reduceUpdaterEvent(
  state: DesktopUpdateState,
  event: UpdaterEvent,
): DesktopUpdateState {
  switch (event.type) {
    case "checking":
      return {
        ...state,
        status: "checking",
        latestVersion: null,
        progressPercent: null,
        message: null,
        checkedAt: event.at,
      };
    case "available":
      return {
        ...state,
        status: "available",
        latestVersion: event.version,
        progressPercent: 0,
        message: null,
        checkedAt: event.at,
      };
    case "download-progress":
      return {
        ...state,
        status: "downloading",
        progressPercent: clampPercent(event.percent),
      };
    case "downloaded":
      return {
        ...state,
        status: "downloaded",
        latestVersion: event.version,
        progressPercent: 100,
        message: null,
        checkedAt: event.at,
      };
    case "not-available":
      return {
        ...state,
        status: "not-available",
        latestVersion: event.version,
        progressPercent: null,
        message: null,
        checkedAt: event.at,
      };
    case "error":
      return {
        ...state,
        status: "error",
        progressPercent: null,
        message: event.message,
        checkedAt: event.at,
      };
  }
}

/** Minimal shape of `electron-updater`'s autoUpdater used by the controller. */
export interface UpdaterLike {
  autoDownload: boolean;
  autoInstallOnAppQuit: boolean;
  on(event: string, listener: (...args: unknown[]) => void): unknown;
  removeListener(event: string, listener: (...args: unknown[]) => void): unknown;
  checkForUpdates(): Promise<unknown>;
  quitAndInstall(isSilent?: boolean, isForceRunAfter?: boolean): void;
}

export interface UpdateControllerOptions {
  updater: UpdaterLike;
  currentVersion: string;
  broadcast: (state: DesktopUpdateState) => void;
  now?: () => Date;
}

export interface UpdateController {
  getState(): DesktopUpdateState;
  check(): Promise<DesktopUpdateState>;
  install(): void;
  dispose(): void;
}

function errorMessage(error: unknown): string {
  if (error instanceof Error && error.message.length > 0) {
    return error.message;
  }
  return "The update check failed.";
}

function readVersion(payload: unknown): string | null {
  if (typeof payload !== "object" || payload === null) {
    return null;
  }
  const version = (payload as { version?: unknown }).version;
  return typeof version === "string" && version.trim().length > 0 ? version.trim() : null;
}

function readPercent(payload: unknown): number {
  if (typeof payload !== "object" || payload === null) {
    return 0;
  }
  const percent = (payload as { percent?: unknown }).percent;
  return typeof percent === "number" ? percent : 0;
}

/**
 * Wires `electron-updater` events into a single state, broadcasts every change,
 * and exposes check/install controls for the renderer.
 */
export function createUpdateController({
  updater,
  currentVersion,
  broadcast,
  now = () => new Date(),
}: UpdateControllerOptions): UpdateController {
  let state = initialUpdateState(currentVersion);
  const listeners: { event: string; handler: (...args: unknown[]) => void }[] = [];

  updater.autoDownload = true;
  updater.autoInstallOnAppQuit = true;

  function emit(event: UpdaterEvent): void {
    state = reduceUpdaterEvent(state, event);
    broadcast(state);
  }

  function on(event: string, handler: (...args: unknown[]) => void): void {
    updater.on(event, handler);
    listeners.push({ event, handler });
  }

  const at = (): string => now().toISOString();

  on("checking-for-update", () => emit({ type: "checking", at: at() }));
  on("update-available", (info) => {
    emit({ type: "available", version: readVersion(info) ?? "unknown", at: at() });
  });
  on("update-not-available", (info) => {
    emit({ type: "not-available", version: readVersion(info) ?? currentVersion, at: at() });
  });
  on("download-progress", (progress) => {
    emit({ type: "download-progress", percent: readPercent(progress) });
  });
  on("update-downloaded", (info) => {
    emit({ type: "downloaded", version: readVersion(info) ?? state.latestVersion ?? "unknown", at: at() });
  });
  on("error", (error) => emit({ type: "error", message: errorMessage(error), at: at() }));

  return {
    getState: () => state,
    check: async () => {
      if (state.status === "checking") {
        return state;
      }
      try {
        await updater.checkForUpdates();
      } catch (error) {
        emit({ type: "error", message: errorMessage(error), at: at() });
      }
      return state;
    },
    install: () => {
      updater.quitAndInstall(false, true);
    },
    dispose: () => {
      for (const { event, handler } of listeners) {
        updater.removeListener(event, handler);
      }
      listeners.length = 0;
    },
  };
}
