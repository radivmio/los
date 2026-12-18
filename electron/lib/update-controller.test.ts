import { EventEmitter } from "node:events";
import { describe, expect, it, vi } from "vitest";
import {
  createUpdateController,
  initialUpdateState,
  reduceUpdaterEvent,
  unsupportedUpdateState,
  type DesktopUpdateState,
  type UpdaterLike,
} from "./update-controller";

const NOW = new Date("2026-12-18T12:00:00.000Z");

function baseState(): DesktopUpdateState {
  return initialUpdateState("0.1.1");
}

class FakeUpdater extends EventEmitter {
  autoDownload = false;
  autoInstallOnAppQuit = false;
  checkForUpdates = vi.fn(async () => {
    this.emit("checking-for-update");
    this.emit("update-available", { version: "0.2.0" });
    this.emit("download-progress", { percent: 41.6 });
    this.emit("update-downloaded", { version: "0.2.0" });
  });
  quitAndInstall = vi.fn();

  asUpdater(): UpdaterLike {
    return this as unknown as UpdaterLike;
  }
}

describe("reduceUpdaterEvent", () => {
  it("moves from idle through checking, available, downloading, and downloaded", () => {
    let state = baseState();

    state = reduceUpdaterEvent(state, { type: "checking", at: NOW.toISOString() });
    expect(state).toMatchObject({ status: "checking", checkedAt: NOW.toISOString() });

    state = reduceUpdaterEvent(state, {
      type: "available",
      version: "0.2.0",
      at: NOW.toISOString(),
    });
    expect(state).toMatchObject({
      status: "available",
      latestVersion: "0.2.0",
      progressPercent: 0,
    });

    state = reduceUpdaterEvent(state, { type: "download-progress", percent: 41.6 });
    expect(state).toMatchObject({ status: "downloading", progressPercent: 42 });

    state = reduceUpdaterEvent(state, {
      type: "downloaded",
      version: "0.2.0",
      at: NOW.toISOString(),
    });
    expect(state).toMatchObject({ status: "downloaded", progressPercent: 100 });
  });

  it("reports up-to-date checks and clamps bad progress values", () => {
    let state = reduceUpdaterEvent(baseState(), {
      type: "not-available",
      version: "0.1.1",
      at: NOW.toISOString(),
    });
    expect(state).toMatchObject({
      status: "not-available",
      latestVersion: "0.1.1",
      checkedAt: NOW.toISOString(),
    });

    state = reduceUpdaterEvent(state, { type: "download-progress", percent: 180 });
    expect(state.progressPercent).toBe(100);

    state = reduceUpdaterEvent(state, { type: "download-progress", percent: -3 });
    expect(state.progressPercent).toBe(0);

    state = reduceUpdaterEvent(state, { type: "download-progress", percent: Number.NaN });
    expect(state.progressPercent).toBe(0);
  });

  it("records errors and clears download progress", () => {
    const state = reduceUpdaterEvent(
      { ...baseState(), status: "downloading", progressPercent: 55 },
      { type: "error", message: "offline", at: NOW.toISOString() },
    );
    expect(state).toMatchObject({
      status: "error",
      message: "offline",
      progressPercent: null,
    });
  });
});

describe("createUpdateController", () => {
  it("enables automatic download and broadcasts every updater event", async () => {
    const updater = new FakeUpdater();
    const broadcasts: DesktopUpdateState[] = [];
    const controller = createUpdateController({
      updater: updater.asUpdater(),
      currentVersion: "0.1.1",
      broadcast: (state) => broadcasts.push(state),
      now: () => NOW,
    });

    expect(updater.autoDownload).toBe(true);
    expect(updater.autoInstallOnAppQuit).toBe(true);
    expect(controller.getState()).toMatchObject({ status: "idle", currentVersion: "0.1.1" });

    await controller.check();

    expect(broadcasts.map((state) => state.status)).toEqual([
      "checking",
      "available",
      "downloading",
      "downloaded",
    ]);
    expect(controller.getState()).toMatchObject({
      status: "downloaded",
      latestVersion: "0.2.0",
      progressPercent: 100,
      checkedAt: NOW.toISOString(),
    });
  });

  it("reports check failures and installer errors as an error state", async () => {
    const updater = new FakeUpdater();
    updater.checkForUpdates.mockImplementationOnce(async () => {
      throw new Error("GitHub is unreachable");
    });
    const broadcasts: DesktopUpdateState[] = [];
    const controller = createUpdateController({
      updater: updater.asUpdater(),
      currentVersion: "0.1.1",
      broadcast: (state) => broadcasts.push(state),
      now: () => NOW,
    });

    await controller.check();
    expect(controller.getState()).toMatchObject({
      status: "error",
      message: "GitHub is unreachable",
    });

    updater.emit("error", new Error("download failed"));
    expect(controller.getState()).toMatchObject({ status: "error", message: "download failed" });
    expect(broadcasts).toHaveLength(2);
  });

  it("does not stack checks while one is in flight", async () => {
    const updater = new FakeUpdater();
    let resolveCheck: () => void = () => {};
    updater.checkForUpdates.mockImplementationOnce(() => {
      updater.emit("checking-for-update");
      return new Promise<void>((resolve) => {
        resolveCheck = resolve;
      });
    });
    const controller = createUpdateController({
      updater: updater.asUpdater(),
      currentVersion: "0.1.1",
      broadcast: () => {},
      now: () => NOW,
    });

    const pending = controller.check();
    await controller.check();
    expect(updater.checkForUpdates).toHaveBeenCalledTimes(1);

    resolveCheck();
    await pending;
    expect(controller.getState().status).toBe("checking");
  });

  it("installs quietly and stops broadcasting after dispose", () => {
    const updater = new FakeUpdater();
    const broadcasts: DesktopUpdateState[] = [];
    const controller = createUpdateController({
      updater: updater.asUpdater(),
      currentVersion: "0.1.1",
      broadcast: (state) => broadcasts.push(state),
      now: () => NOW,
    });

    controller.install();
    expect(updater.quitAndInstall).toHaveBeenCalledWith(false, true);

    controller.dispose();
    updater.emit("checking-for-update");
    expect(broadcasts).toHaveLength(0);
  });
});

describe("unsupportedUpdateState", () => {
  it("marks builds without the auto-updater", () => {
    expect(unsupportedUpdateState("0.1.1")).toEqual({
      status: "unsupported",
      currentVersion: "0.1.1",
      latestVersion: null,
      progressPercent: null,
      message: null,
      checkedAt: null,
    });
  });
});
