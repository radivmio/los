import { afterEach, describe, expect, it, vi } from "vitest";
import { MIN_SESSION_SECRET_LENGTH, SESSION_COOKIE_NAME } from "@/lib/auth/config";
import { verifySessionToken } from "@/lib/auth/session";
import { POST } from "./route";

const PASSWORD = "correct horse battery staple";
const SECRET = "s".repeat(MIN_SESSION_SECRET_LENGTH);
let ipCounter = 0;

function nextIp(): string {
  ipCounter += 1;
  return `10.0.0.${ipCounter}`;
}

function loginRequest(body: unknown, ip: string = nextIp()): Request {
  return new Request("http://localhost/api/auth/login", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-forwarded-for": ip,
    },
    body: JSON.stringify(body),
  });
}

function configureAuth(): void {
  vi.stubEnv("LIFEOS_PASSWORD", PASSWORD);
  vi.stubEnv("LIFEOS_SESSION_SECRET", SECRET);
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("POST /api/auth/login", () => {
  it("sets a signed HttpOnly session cookie for the correct password", async () => {
    configureAuth();
    const response = await POST(loginRequest({ password: PASSWORD }));
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ ok: true });
    expect(response.headers.get("Cache-Control")).toBe("no-store");

    const cookie = response.headers.get("set-cookie");
    expect(cookie).not.toBeNull();
    expect(cookie).toContain(`${SESSION_COOKIE_NAME}=`);
    expect(cookie).toContain("Path=/");
    expect(cookie).toContain("HttpOnly");
    expect(cookie).toContain("SameSite=Lax");
    expect(cookie).toContain(`Max-Age=${60 * 60 * 24 * 30}`);
    expect(cookie).not.toContain("Secure");

    const value = cookie!
      .split(";")[0]
      .slice(`${SESSION_COOKIE_NAME}=`.length);
    expect(verifySessionToken(decodeURIComponent(value), Date.now(), SECRET)).toBe(true);
  });

  it("honors LIFEOS_SESSION_TTL_SECONDS", async () => {
    configureAuth();
    vi.stubEnv("LIFEOS_SESSION_TTL_SECONDS", "120");
    const response = await POST(loginRequest({ password: PASSWORD }));
    expect(response.headers.get("set-cookie")).toContain("Max-Age=120");
  });

  it("rejects a wrong password with 401 and no cookie", async () => {
    configureAuth();
    const response = await POST(loginRequest({ password: "guess" }));
    expect(response.status).toBe(401);
    expect(response.headers.get("set-cookie")).toBeNull();
    await expect(response.json()).resolves.toMatchObject({
      error: { code: "INVALID_CREDENTIALS" },
    });
  });

  it("rejects malformed bodies", async () => {
    configureAuth();
    const missing = await POST(loginRequest({ password: "" }));
    expect(missing.status).toBe(400);
    const wrongType = await POST(loginRequest({ password: 42 }));
    expect(wrongType.status).toBe(400);
    const invalidJson = await POST(
      new Request("http://localhost/api/auth/login", {
        method: "POST",
        headers: { "x-forwarded-for": nextIp() },
        body: "{",
      }),
    );
    expect(invalidJson.status).toBe(400);
    await expect(invalidJson.json()).resolves.toMatchObject({
      error: { code: "INVALID_JSON" },
    });
  });

  it("returns 503 when authentication is not configured", async () => {
    vi.stubEnv("LIFEOS_PASSWORD", "");
    vi.stubEnv("LIFEOS_SESSION_SECRET", "");
    const response = await POST(loginRequest({ password: PASSWORD }));
    expect(response.status).toBe(503);
    await expect(response.json()).resolves.toMatchObject({
      error: { code: "AUTH_NOT_CONFIGURED" },
    });
  });

  it("throttles repeated failures per client IP", async () => {
    configureAuth();
    const ip = nextIp();
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const response = await POST(loginRequest({ password: "wrong" }, ip));
      expect(response.status).toBe(401);
    }
    const blocked = await POST(loginRequest({ password: PASSWORD }, ip));
    expect(blocked.status).toBe(429);
    expect(Number(blocked.headers.get("Retry-After"))).toBeGreaterThan(0);
    await expect(blocked.json()).resolves.toMatchObject({
      error: { code: "TOO_MANY_ATTEMPTS" },
    });

    const otherClient = await POST(loginRequest({ password: PASSWORD }, nextIp()));
    expect(otherClient.status).toBe(200);
  });
});
