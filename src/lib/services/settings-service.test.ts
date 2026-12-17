import { beforeEach, describe, expect, it, vi } from "vitest";
import { createInMemorySettingsRepository } from "../../test/support/in-memory-settings-repository";
import type { SettingsRepository } from "../data/settings-repository";
import { ValidationError } from "../domain/errors";
import * as settings from "./settings-service";

let repository: SettingsRepository;

beforeEach(() => {
  repository = createInMemorySettingsRepository();
});

describe("settings service", () => {
  it("defaults to no hidden features before anything is saved", async () => {
    await expect(settings.getWorkspaceSettings(repository)).resolves.toEqual({
      hiddenFeatures: [],
      updatedAt: null,
    });
  });

  it("saves hidden features with a timestamp and reads them back", async () => {
    const now = new Date("2026-12-17T10:00:00.000Z");
    const saved = await settings.saveWorkspaceSettings(
      { hiddenFeatures: ["tasks", "tasks"] },
      now,
      repository,
    );
    expect(saved).toEqual({
      hiddenFeatures: ["tasks"],
      updatedAt: "2026-12-17T10:00:00.000Z",
    });
    await expect(settings.getWorkspaceSettings(repository)).resolves.toEqual(saved);
  });

  it("rejects invalid settings without writing", async () => {
    const saveSpy = vi.spyOn(repository, "save");
    await expect(
      settings.saveWorkspaceSettings({ hiddenFeatures: ["nope"] }, new Date(), repository),
    ).rejects.toBeInstanceOf(ValidationError);
    expect(saveSpy).not.toHaveBeenCalled();
  });

  it("propagates repository failures", async () => {
    const failure = new Error("Firestore unavailable");
    vi.spyOn(repository, "get").mockRejectedValueOnce(failure);
    await expect(settings.getWorkspaceSettings(repository)).rejects.toBe(failure);

    vi.spyOn(repository, "save").mockRejectedValueOnce(failure);
    await expect(
      settings.saveWorkspaceSettings({ hiddenFeatures: [] }, new Date(), repository),
    ).rejects.toBe(failure);
  });
});
