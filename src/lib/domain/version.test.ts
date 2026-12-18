import { describe, expect, it } from "vitest";
import {
  compareVersions,
  evaluateRelease,
  formatVersion,
  normalizeVersion,
  parseVersion,
  type ReleaseInfo,
} from "./version";

const RELEASE: ReleaseInfo = {
  tagName: "v0.2.0",
  releaseUrl: "https://github.com/radivmio/los/releases/tag/v0.2.0",
  publishedAt: "2026-12-18T10:00:00.000Z",
  notes: "Faster home dashboard.",
};

describe("parseVersion", () => {
  it("accepts semver with an optional v prefix, prerelease, and build metadata", () => {
    expect(parseVersion("1.2.3")).toEqual({ major: 1, minor: 2, patch: 3, prerelease: [] });
    expect(parseVersion("v0.1.0")).toEqual({ major: 0, minor: 1, patch: 0, prerelease: [] });
    expect(parseVersion(" 2.0.0-rc.1+build.9 ")).toEqual({
      major: 2,
      minor: 0,
      patch: 0,
      prerelease: ["rc", "1"],
    });
  });

  it("rejects non-versions", () => {
    expect(parseVersion("latest")).toBeNull();
    expect(parseVersion("1.2")).toBeNull();
    expect(parseVersion("v1.2.3.4")).toBeNull();
    expect(parseVersion("")).toBeNull();
  });
});

describe("normalizeVersion", () => {
  it("strips the v prefix and build metadata", () => {
    expect(normalizeVersion("v1.2.3")).toBe("1.2.3");
    expect(normalizeVersion("1.2.3-beta.2+sha.abc")).toBe("1.2.3-beta.2");
    expect(formatVersion(parseVersion("0.0.9")!)).toBe("0.0.9");
  });

  it("returns null for unparsable input", () => {
    expect(normalizeVersion("release")).toBeNull();
  });
});

describe("compareVersions", () => {
  it("orders by major, minor, then patch", () => {
    expect(compareVersions("0.1.0", "0.2.0")).toBe(-1);
    expect(compareVersions("0.2.0", "0.1.0")).toBe(1);
    expect(compareVersions("1.0.0", "0.9.9")).toBe(1);
    expect(compareVersions("0.1.10", "0.1.9")).toBe(1);
    expect(compareVersions("v0.1.0", "0.1.0")).toBe(0);
    expect(compareVersions("0.1.0+build.1", "0.1.0+build.2")).toBe(0);
  });

  it("ranks releases above prereleases of the same core version", () => {
    expect(compareVersions("0.2.0", "0.2.0-rc.1")).toBe(1);
    expect(compareVersions("0.2.0-rc.1", "0.2.0")).toBe(-1);
    expect(compareVersions("0.2.0-beta.2", "0.2.0-beta.11")).toBe(-1);
    expect(compareVersions("0.2.0-alpha", "0.2.0-alpha.1")).toBe(-1);
    expect(compareVersions("0.2.0-alpha.1", "0.2.0-beta")).toBe(-1);
    expect(compareVersions("0.2.0-rc.1", "0.2.0-rc.1")).toBe(0);
  });

  it("returns null when either side is not a version", () => {
    expect(compareVersions("0.1.0", "nope")).toBeNull();
    expect(compareVersions("latest", "0.1.0")).toBeNull();
  });
});

describe("evaluateRelease", () => {
  it("reports an update when the latest tag is newer", () => {
    expect(evaluateRelease("0.1.0", RELEASE)).toEqual({
      status: "update-available",
      currentVersion: "0.1.0",
      latestVersion: "0.2.0",
      releaseUrl: RELEASE.releaseUrl,
      publishedAt: RELEASE.publishedAt,
      notes: RELEASE.notes,
    });
  });

  it("reports up-to-date when the running version matches or leads", () => {
    expect(evaluateRelease("v0.2.0", RELEASE)).toEqual({
      status: "up-to-date",
      currentVersion: "0.2.0",
      latestVersion: "0.2.0",
      releaseUrl: RELEASE.releaseUrl,
      publishedAt: RELEASE.publishedAt,
    });
    expect(evaluateRelease("0.3.0", RELEASE)).toMatchObject({
      status: "up-to-date",
      currentVersion: "0.3.0",
      latestVersion: "0.2.0",
    });
    expect(evaluateRelease("0.2.1", { ...RELEASE, tagName: "v0.2.0-rc.1" })).toMatchObject({
      status: "up-to-date",
    });
  });

  it("treats a missing release or a non-version tag as no-release", () => {
    expect(evaluateRelease("0.1.0", null)).toEqual({
      status: "no-release",
      currentVersion: "0.1.0",
    });
    expect(evaluateRelease("0.1.0", { ...RELEASE, tagName: "initial-drop" })).toEqual({
      status: "no-release",
      currentVersion: "0.1.0",
    });
  });

  it("reports an error when the running version is unparsable", () => {
    expect(evaluateRelease("dev-build", RELEASE)).toMatchObject({
      status: "error",
      currentVersion: "dev-build",
    });
  });
});
