/** Semver parts with build metadata stripped, as read from a tag or package.json. */
export interface ParsedVersion {
  major: number;
  minor: number;
  patch: number;
  prerelease: string[];
}

const VERSION_PATTERN =
  /^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/;

/** Parses `1.2.3`, `v1.2.3`, `1.2.3-rc.1`, and `v1.2.3+build.7`; anything else is null. */
export function parseVersion(input: string): ParsedVersion | null {
  const match = VERSION_PATTERN.exec(input.trim());
  if (!match) {
    return null;
  }
  const [, major, minor, patch, prerelease] = match;
  return {
    major: Number(major),
    minor: Number(minor),
    patch: Number(patch),
    prerelease: prerelease ? prerelease.split(".") : [],
  };
}

/** Canonical version string without the `v` prefix or build metadata. */
export function formatVersion(version: ParsedVersion): string {
  const core = `${version.major}.${version.minor}.${version.patch}`;
  return version.prerelease.length > 0
    ? `${core}-${version.prerelease.join(".")}`
    : core;
}

/**
 * Returns the canonical `major.minor.patch[-prerelease]` form for a version
 * string, or null when the input is not a version.
 */
export function normalizeVersion(input: string): string | null {
  const parsed = parseVersion(input);
  return parsed ? formatVersion(parsed) : null;
}

function comparePrerelease(left: readonly string[], right: readonly string[]): number {
  if (left.length === 0 && right.length === 0) {
    return 0;
  }
  // A release outranks any pre-release with the same core version.
  if (left.length === 0) {
    return 1;
  }
  if (right.length === 0) {
    return -1;
  }
  const length = Math.max(left.length, right.length);
  for (let index = 0; index < length; index += 1) {
    const a = left[index];
    const b = right[index];
    if (a === undefined) {
      return -1;
    }
    if (b === undefined) {
      return 1;
    }
    if (a === b) {
      continue;
    }
    const aNumeric = /^\d+$/.test(a);
    const bNumeric = /^\d+$/.test(b);
    if (aNumeric && bNumeric) {
      return Number(a) < Number(b) ? -1 : 1;
    }
    if (aNumeric) {
      return -1;
    }
    if (bNumeric) {
      return 1;
    }
    return a < b ? -1 : 1;
  }
  return 0;
}

/**
 * Compares two version strings: negative when `a` is older, positive when `a`
 * is newer, zero when equal, null when either side is not a version.
 */
export function compareVersions(a: string, b: string): number | null {
  const left = parseVersion(a);
  const right = parseVersion(b);
  if (!left || !right) {
    return null;
  }
  if (left.major !== right.major) {
    return left.major < right.major ? -1 : 1;
  }
  if (left.minor !== right.minor) {
    return left.minor < right.minor ? -1 : 1;
  }
  if (left.patch !== right.patch) {
    return left.patch < right.patch ? -1 : 1;
  }
  return comparePrerelease(left.prerelease, right.prerelease);
}

/** Release details distilled from the GitHub releases API. */
export interface ReleaseInfo {
  tagName: string;
  releaseUrl: string;
  publishedAt: string | null;
  notes: string;
}

export type UpdateStatus =
  | {
      status: "update-available";
      currentVersion: string;
      latestVersion: string;
      releaseUrl: string;
      publishedAt: string | null;
      notes: string;
    }
  | {
      status: "up-to-date";
      currentVersion: string;
      latestVersion: string;
      releaseUrl: string;
      publishedAt: string | null;
    }
  | {
      status: "no-release";
      currentVersion: string;
    }
  | {
      status: "error";
      currentVersion: string;
      message: string;
    };

export type UpdateCheckResult = UpdateStatus & { checkedAt: string };

/**
 * Compares the running version against the newest published release.
 * A missing release or a tag that is not a version is reported as no-release;
 * an unparsable running version is reported as an error.
 */
export function evaluateRelease(
  currentVersion: string,
  release: ReleaseInfo | null,
): UpdateStatus {
  const parsedCurrent = parseVersion(currentVersion);
  if (!parsedCurrent) {
    return {
      status: "error",
      currentVersion,
      message: `The running version "${currentVersion}" is not a valid version number.`,
    };
  }
  const current = formatVersion(parsedCurrent);
  if (!release) {
    return { status: "no-release", currentVersion: current };
  }
  const parsedLatest = parseVersion(release.tagName);
  if (!parsedLatest) {
    return { status: "no-release", currentVersion: current };
  }
  const latest = formatVersion(parsedLatest);
  const order = compareVersions(latest, current) ?? 0;
  if (order > 0) {
    return {
      status: "update-available",
      currentVersion: current,
      latestVersion: latest,
      releaseUrl: release.releaseUrl,
      publishedAt: release.publishedAt,
      notes: release.notes,
    };
  }
  return {
    status: "up-to-date",
    currentVersion: current,
    latestVersion: latest,
    releaseUrl: release.releaseUrl,
    publishedAt: release.publishedAt,
  };
}
