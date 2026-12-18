import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  checkForUpdates,
  currentAppVersion,
  resetUpdateCache,
  updateRepository,
  type FetchLike,
} from "./update-service";

const NOW = new Date("2026-12-18T12:00:00.000Z");

function jsonResponse(body: unknown, status = 200): Response {
  return Response.json(body, { status });
}

function releasePayload(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    tag_name: "v0.2.0",
    html_url: "https://github.com/radivmio/los/releases/tag/v0.2.0",
    published_at: "2026-12-18T09:00:00.000Z",
    body: "Top shortcuts on Home and a faster dashboard.",
    ...overrides,
  };
}

function stubFetch(response: Response | Error): {
  fetchImpl: FetchLike;
  calls: { url: string; init?: RequestInit }[];
} {
  const calls: { url: string; init?: RequestInit }[] = [];
  const fetchImpl: FetchLike = (url, init) => {
    calls.push({ url, init });
    return response instanceof Error ? Promise.reject(response) : Promise.resolve(response);
  };
  return { fetchImpl, calls };
}

beforeEach(() => {
  resetUpdateCache();
});

describe("currentAppVersion", () => {
  it("reads the normalized version from package.json", () => {
    expect(currentAppVersion()).toBe("0.1.0");
  });
});

describe("updateRepository", () => {
  it("defaults to the project repository and honors a valid override", () => {
    expect(updateRepository({})).toBe("radivmio/los");
    expect(updateRepository({ LIFEOS_UPDATE_REPO: "someone/fork" })).toBe("someone/fork");
    expect(updateRepository({ LIFEOS_UPDATE_REPO: "not a repo" })).toBe("radivmio/los");
    expect(updateRepository({ LIFEOS_UPDATE_REPO: "https://github.com/a/b" })).toBe("radivmio/los");
  });
});

describe("checkForUpdates", () => {
  it("reports an available update from the latest GitHub release", async () => {
    const { fetchImpl, calls } = stubFetch(jsonResponse(releasePayload()));

    const result = await checkForUpdates({
      fetchImpl,
      now: () => NOW,
      token: null,
      useCache: false,
    });

    expect(result).toEqual({
      status: "update-available",
      currentVersion: "0.1.0",
      latestVersion: "0.2.0",
      releaseUrl: "https://github.com/radivmio/los/releases/tag/v0.2.0",
      publishedAt: "2026-12-18T09:00:00.000Z",
      notes: "Top shortcuts on Home and a faster dashboard.",
      checkedAt: "2026-12-18T12:00:00.000Z",
    });
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe("https://api.github.com/repos/radivmio/los/releases/latest");
    const headers = calls[0].init?.headers as Record<string, string>;
    expect(headers.Accept).toBe("application/vnd.github+json");
    expect(headers["User-Agent"]).toBe("LifeOS/0.1.0");
    expect(headers.Authorization).toBeUndefined();
    expect(calls[0].init?.cache).toBe("no-store");
  });

  it("reports up-to-date when the running version matches or leads the release", async () => {
    const same = stubFetch(jsonResponse(releasePayload({ tag_name: "v0.1.0" })));
    await expect(
      checkForUpdates({ fetchImpl: same.fetchImpl, now: () => NOW, useCache: false }),
    ).resolves.toMatchObject({ status: "up-to-date", currentVersion: "0.1.0", latestVersion: "0.1.0" });

    const ahead = stubFetch(jsonResponse(releasePayload({ tag_name: "0.0.9" })));
    await expect(
      checkForUpdates({ fetchImpl: ahead.fetchImpl, now: () => NOW, useCache: false }),
    ).resolves.toMatchObject({ status: "up-to-date", currentVersion: "0.1.0", latestVersion: "0.0.9" });
  });

  it("sends the token when one is configured", async () => {
    const { fetchImpl, calls } = stubFetch(jsonResponse(releasePayload()));
    await checkForUpdates({ fetchImpl, token: "ghp_secret", useCache: false });

    const headers = calls[0].init?.headers as Record<string, string>;
    expect(headers.Authorization).toBe("Bearer ghp_secret");
  });

  it("reports no-release when the repository has no published release", async () => {
    const { fetchImpl } = stubFetch(jsonResponse({ message: "Not Found" }, 404));

    await expect(
      checkForUpdates({ fetchImpl, now: () => NOW, useCache: false }),
    ).resolves.toEqual({
      status: "no-release",
      currentVersion: "0.1.0",
      checkedAt: "2026-12-18T12:00:00.000Z",
    });
  });

  it("reports no-release when the release tag is not a version", async () => {
    const { fetchImpl } = stubFetch(jsonResponse(releasePayload({ tag_name: "first-drop" })));

    await expect(checkForUpdates({ fetchImpl, now: () => NOW, useCache: false })).resolves.toMatchObject(
      { status: "no-release", currentVersion: "0.1.0" },
    );
  });

  it("explains rate limiting on 403 and 429", async () => {
    for (const status of [403, 429]) {
      const { fetchImpl } = stubFetch(jsonResponse({ message: "rate limited" }, status));
      const result = await checkForUpdates({ fetchImpl, now: () => NOW, useCache: false });
      expect(result).toMatchObject({ status: "error", currentVersion: "0.1.0" });
      expect(result.status === "error" && result.message).toMatch(/rate-limiting/);
    }
  });

  it("surfaces other HTTP failures with the status code", async () => {
    const { fetchImpl } = stubFetch(jsonResponse({ message: "boom" }, 500));
    const result = await checkForUpdates({ fetchImpl, now: () => NOW, useCache: false });
    expect(result).toMatchObject({ status: "error", checkedAt: "2026-12-18T12:00:00.000Z" });
    expect(result.status === "error" && result.message).toContain("status 500");
  });

  it("handles network failures and timeouts", async () => {
    const offline = stubFetch(new TypeError("fetch failed"));
    const offlineResult = await checkForUpdates({ fetchImpl: offline.fetchImpl, now: () => NOW, useCache: false });
    expect(offlineResult).toMatchObject({ status: "error" });
    expect(offlineResult.status === "error" && offlineResult.message).toMatch(/Could not reach GitHub/);

    const timeout = new Error("The operation was aborted due to timeout");
    timeout.name = "TimeoutError";
    const timedOut = stubFetch(timeout);
    const timeoutResult = await checkForUpdates({ fetchImpl: timedOut.fetchImpl, now: () => NOW, useCache: false });
    expect(timeoutResult.status === "error" && timeoutResult.message).toMatch(/within 8 seconds/);
  });

  it("handles unreadable payloads and missing tags", async () => {
    const badJson: FetchLike = () => Promise.resolve(new Response("not json", { status: 200 }));
    const unreadable = await checkForUpdates({ fetchImpl: badJson, now: () => NOW, useCache: false });
    expect(unreadable.status === "error" && unreadable.message).toMatch(/unreadable/);

    const noTag = stubFetch(jsonResponse(releasePayload({ tag_name: 42 })));
    const missing = await checkForUpdates({ fetchImpl: noTag.fetchImpl, now: () => NOW, useCache: false });
    expect(missing.status === "error" && missing.message).toMatch(/missing a tag/);
  });

  it("truncates long release notes and falls back to the releases page for bad URLs", async () => {
    const longNotes = "a".repeat(2500);
    const { fetchImpl } = stubFetch(
      jsonResponse(
        releasePayload({
          body: longNotes,
          html_url: "javascript:alert(1)",
          published_at: "not-a-date",
        }),
      ),
    );
    const result = await checkForUpdates({ fetchImpl, now: () => NOW, useCache: false });

    expect(result).toMatchObject({
      status: "update-available",
      releaseUrl: "https://github.com/radivmio/los/releases",
      publishedAt: null,
    });
    expect(result.status === "update-available" && result.notes.length).toBe(2001);
    expect(result.status === "update-available" && result.notes.endsWith("…")).toBe(true);
  });

  it("caches successful checks for five minutes and never caches errors", async () => {
    let response: Response = jsonResponse(releasePayload());
    const fetchImpl: FetchLike = vi.fn(() => Promise.resolve(response));
    let now = new Date("2026-12-18T12:00:00.000Z");

    await checkForUpdates({ fetchImpl, now: () => now });
    await checkForUpdates({ fetchImpl, now: () => new Date(now.getTime() + 4 * 60 * 1000) });
    expect(fetchImpl).toHaveBeenCalledTimes(1);

    now = new Date(now.getTime() + 6 * 60 * 1000);
    await checkForUpdates({ fetchImpl, now: () => now });
    expect(fetchImpl).toHaveBeenCalledTimes(2);

    response = jsonResponse({ message: "boom" }, 500);
    resetUpdateCache();
    const failing: FetchLike = vi.fn(() => Promise.resolve(jsonResponse({ message: "boom" }, 500)));
    await checkForUpdates({ fetchImpl: failing, now: () => now });
    await checkForUpdates({ fetchImpl: failing, now: () => now });
    expect(failing).toHaveBeenCalledTimes(2);
  });
});
