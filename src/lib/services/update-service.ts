import packageJson from "../../../package.json";
import {
  evaluateRelease,
  normalizeVersion,
  type ReleaseInfo,
  type UpdateCheckResult,
  type UpdateStatus,
} from "../domain/version";

/** GitHub repository whose published releases are compared against the app. */
export const DEFAULT_UPDATE_REPOSITORY = "radivmio/los";

/** How long a successful GitHub lookup is reused before asking again. */
export const UPDATE_CACHE_TTL_MS = 5 * 60 * 1000;

const GITHUB_API_ROOT = "https://api.github.com";
const REQUEST_TIMEOUT_MS = 8000;
const MAX_NOTES_LENGTH = 2000;
const REPOSITORY_PATTERN = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

/** Version of the build that is serving requests, read from package.json. */
export function currentAppVersion(): string {
  const raw = typeof packageJson.version === "string" ? packageJson.version : "";
  return normalizeVersion(raw) ?? raw;
}

/**
 * Repository slug in `owner/name` form. `LIFEOS_UPDATE_REPO` overrides the
 * default so forks can point the checker at their own releases.
 */
export function updateRepository(env: Record<string, string | undefined> = process.env): string {
  const configured = (env.LIFEOS_UPDATE_REPO ?? "").trim();
  return REPOSITORY_PATTERN.test(configured) ? configured : DEFAULT_UPDATE_REPOSITORY;
}

function githubToken(env: Record<string, string | undefined> = process.env): string | null {
  const token = (env.GITHUB_TOKEN ?? env.LIFEOS_GITHUB_TOKEN ?? "").trim();
  return token.length > 0 ? token : null;
}

interface CacheEntry {
  key: string;
  storedAt: number;
  result: UpdateCheckResult;
}

let cache: CacheEntry | null = null;

/** Clears the in-memory lookup cache. Intended for tests. */
export function resetUpdateCache(): void {
  cache = null;
}

interface GitHubReleasePayload {
  tag_name?: unknown;
  html_url?: unknown;
  published_at?: unknown;
  body?: unknown;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseRelease(payload: unknown, repository: string): ReleaseInfo | null {
  if (!isRecord(payload)) {
    return null;
  }
  const release = payload as GitHubReleasePayload;
  if (typeof release.tag_name !== "string" || release.tag_name.trim().length === 0) {
    return null;
  }
  const releaseUrl =
    typeof release.html_url === "string" && /^https:\/\//i.test(release.html_url)
      ? release.html_url
      : `https://github.com/${repository}/releases`;
  const publishedAt =
    typeof release.published_at === "string" &&
    !Number.isNaN(Date.parse(release.published_at))
      ? release.published_at
      : null;
  const rawNotes = typeof release.body === "string" ? release.body.trim() : "";
  const notes =
    rawNotes.length > MAX_NOTES_LENGTH ? `${rawNotes.slice(0, MAX_NOTES_LENGTH)}…` : rawNotes;
  return { tagName: release.tag_name.trim(), releaseUrl, publishedAt, notes };
}

type ReleaseLookup =
  | { kind: "release"; release: ReleaseInfo }
  | { kind: "none" }
  | { kind: "error"; message: string };

async function fetchLatestRelease(
  repository: string,
  token: string | null,
  fetchImpl: FetchLike,
): Promise<ReleaseLookup> {
  const headers: Record<string, string> = {
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
    "User-Agent": `LifeOS/${currentAppVersion()}`,
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  let response: Response;
  try {
    response = await fetchImpl(`${GITHUB_API_ROOT}/repos/${repository}/releases/latest`, {
      method: "GET",
      headers,
      cache: "no-store",
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch (error) {
    const timedOut =
      error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError");
    return {
      kind: "error",
      message: timedOut
        ? "GitHub did not answer within 8 seconds."
        : "Could not reach GitHub. Check the network connection and try again.",
    };
  }

  if (response.status === 404) {
    return { kind: "none" };
  }
  if (!response.ok) {
    if (response.status === 403 || response.status === 429) {
      return {
        kind: "error",
        message:
          "GitHub is rate-limiting this machine. Try again in a few minutes or set GITHUB_TOKEN.",
      };
    }
    return { kind: "error", message: `GitHub answered with status ${response.status}.` };
  }

  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    return { kind: "error", message: "GitHub returned an unreadable response." };
  }
  const release = parseRelease(payload, repository);
  if (!release) {
    return { kind: "error", message: "The latest GitHub release is missing a tag." };
  }
  return { kind: "release", release };
}

export interface UpdateCheckOptions {
  currentVersion?: string;
  repository?: string;
  token?: string | null;
  fetchImpl?: FetchLike;
  now?: () => Date;
  useCache?: boolean;
}

/**
 * Fetches the newest GitHub release for the configured repository and
 * compares it with the running app version. Never throws: network, HTTP, and
 * payload problems come back as an `error` status for the UI to display.
 */
export async function checkForUpdates(
  options: UpdateCheckOptions = {},
): Promise<UpdateCheckResult> {
  const currentVersion = options.currentVersion ?? currentAppVersion();
  const repository = options.repository ?? updateRepository();
  const token = options.token === undefined ? githubToken() : options.token;
  const fetchImpl = options.fetchImpl ?? (fetch as FetchLike);
  const now = options.now ?? (() => new Date());
  const useCache = options.useCache !== false;

  const cacheKey = `${repository}|${currentVersion}`;
  const nowMs = now().getTime();
  if (useCache && cache && cache.key === cacheKey && nowMs - cache.storedAt < UPDATE_CACHE_TTL_MS) {
    return cache.result;
  }

  const checkedAt = now().toISOString();
  const lookup = await fetchLatestRelease(repository, token, fetchImpl);
  let status: UpdateStatus;
  if (lookup.kind === "error") {
    status = { status: "error", currentVersion, message: lookup.message };
  } else {
    status = evaluateRelease(
      currentVersion,
      lookup.kind === "release" ? lookup.release : null,
    );
  }
  const result: UpdateCheckResult = { ...status, checkedAt };

  if (useCache && result.status !== "error") {
    cache = { key: cacheKey, storedAt: nowMs, result };
  }
  return result;
}
