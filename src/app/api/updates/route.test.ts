import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "./route";

const mocks = vi.hoisted(() => ({ checkForUpdates: vi.fn() }));

vi.mock("@/lib/services/update-service", () => ({
  checkForUpdates: mocks.checkForUpdates,
}));

beforeEach(() => {
  mocks.checkForUpdates.mockReset();
});

describe("updates API", () => {
  it("returns the update check result with caching disabled", async () => {
    const result = {
      status: "up-to-date",
      currentVersion: "0.1.0",
      latestVersion: "0.1.0",
      releaseUrl: "https://github.com/radivmio/los/releases/tag/v0.1.0",
      publishedAt: "2026-12-18T09:00:00.000Z",
      checkedAt: "2026-12-18T12:00:00.000Z",
    };
    mocks.checkForUpdates.mockResolvedValue(result);

    const response = await GET();

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    await expect(response.json()).resolves.toEqual(result);
  });

  it("maps an unexpected failure to the standard error envelope", async () => {
    mocks.checkForUpdates.mockRejectedValue(new Error("unexpected"));
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const response = await GET();
      expect(response.status).toBe(500);
      await expect(response.json()).resolves.toEqual({
        error: { code: "INTERNAL_ERROR", message: "Something went wrong on our side." },
      });
    } finally {
      errorSpy.mockRestore();
    }
  });
});
