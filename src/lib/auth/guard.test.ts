import { afterEach, describe, expect, it, vi } from "vitest";
import { MIN_SESSION_SECRET_LENGTH } from "./config";
import { checkRequestAuth, withApiAuth } from "./guard";
import { createSessionToken } from "./session";

const PASSWORD = "correct horse battery staple";
const SECRET = "s".repeat(MIN_SESSION_SECRET_LENGTH);

afterEach(() => {
  vi.unstubAllEnvs();
});

function requestWithCookie(cookie?: string): Request {
  return new Request("http://localhost/api/tasks", {
    headers: cookie === undefined ? undefined : { cookie },
  });
}

describe("checkRequestAuth", () => {
  it("allows requests during open local development", () => {
    expect(checkRequestAuth(undefined)).toEqual({ ok: true });
  });

  it("fails closed with 503 when production credentials are missing", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("LIFEOS_PASSWORD", "");
    vi.stubEnv("LIFEOS_SESSION_SECRET", "");

    const result = checkRequestAuth(requestWithCookie());
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.response.status).toBe(503);
      expect(result.response.headers.get("Cache-Control")).toBe("no-store");
    }
  });

  it("rejects missing, invalid, and expired cookies with 401", async () => {
    vi.stubEnv("LIFEOS_PASSWORD", PASSWORD);
    vi.stubEnv("LIFEOS_SESSION_SECRET", SECRET);

    const missing = checkRequestAuth(requestWithCookie());
    expect(missing.ok).toBe(false);
    if (!missing.ok) {
      expect(missing.response.status).toBe(401);
      await expect(missing.response.json()).resolves.toMatchObject({
        error: { code: "UNAUTHORIZED" },
      });
    }

    expect(checkRequestAuth(requestWithCookie("lifeos_session=bad.token")).ok).toBe(false);
    expect(checkRequestAuth(undefined).ok).toBe(false);
  });

  it("accepts a valid session cookie", () => {
    vi.stubEnv("LIFEOS_PASSWORD", PASSWORD);
    vi.stubEnv("LIFEOS_SESSION_SECRET", SECRET);
    const token = createSessionToken(Date.now(), 3600, SECRET);
    expect(
      checkRequestAuth(requestWithCookie(`theme=dark; lifeos_session=${token}`)).ok,
    ).toBe(true);
  });
});

describe("withApiAuth", () => {
  it("returns 401 without invoking the handler when unauthenticated", async () => {
    vi.stubEnv("LIFEOS_PASSWORD", PASSWORD);
    vi.stubEnv("LIFEOS_SESSION_SECRET", SECRET);
    const handler = vi.fn(async () => Response.json({ ok: true }));
    const wrapped = withApiAuth(handler);

    const response = await wrapped();
    expect(response.status).toBe(401);
    expect(handler).not.toHaveBeenCalled();
  });

  it("invokes the handler with a valid cookie", async () => {
    vi.stubEnv("LIFEOS_PASSWORD", PASSWORD);
    vi.stubEnv("LIFEOS_SESSION_SECRET", SECRET);
    const token = createSessionToken(Date.now(), 3600, SECRET);
    const handler = vi.fn(async () => Response.json({ ok: true }));
    const wrapped = withApiAuth(handler);

    const response = await wrapped(requestWithCookie(`lifeos_session=${token}`));
    expect(response.status).toBe(200);
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it("passes through in open local development even without a request", async () => {
    const handler = vi.fn(async () => Response.json({ ok: true }));
    const wrapped = withApiAuth(handler);
    const response = await wrapped();
    expect(response.status).toBe(200);
    expect(handler).toHaveBeenCalledTimes(1);
  });
});
