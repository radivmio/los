import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  MIN_SESSION_SECRET_LENGTH,
  SESSION_COOKIE_NAME,
} from "@/lib/auth/config";
import { createSessionToken } from "@/lib/auth/session";
import { config, proxy } from "./proxy";

const PASSWORD = "correct horse battery staple";
const SECRET = "s".repeat(MIN_SESSION_SECRET_LENGTH);

afterEach(() => {
  vi.unstubAllEnvs();
});

function configureAuth(): void {
  vi.stubEnv("LIFEOS_PASSWORD", PASSWORD);
  vi.stubEnv("LIFEOS_SESSION_SECRET", SECRET);
}

function request(path: string, token?: string): NextRequest {
  return new NextRequest(`http://localhost${path}`, {
    headers: token === undefined ? undefined : { cookie: `${SESSION_COOKIE_NAME}=${token}` },
  });
}

function validToken(): string {
  return createSessionToken(Date.now(), 3600, SECRET);
}

function isPassThrough(response: Response): boolean {
  return response.headers.get("x-middleware-next") === "1";
}

describe("proxy access gate", () => {
  it("protects static-free paths and keeps the proxy matcher excluding assets", () => {
    expect(config.matcher[0]).toContain("_next/static");
    expect(config.matcher[0]).toContain("_next/image");
  });

  it("redirects unauthenticated page requests to /login with a return path", () => {
    configureAuth();
    const response = proxy(request("/tasks?filter=open"));
    expect(response.status).toBe(307);
    const location = new URL(response.headers.get("location") ?? "");
    expect(location.pathname).toBe("/login");
    expect(location.searchParams.get("next")).toBe("/tasks?filter=open");
  });

  it("redirects unauthenticated root requests without a next parameter", () => {
    configureAuth();
    const response = proxy(request("/"));
    expect(response.status).toBe(307);
    expect(new URL(response.headers.get("location") ?? "").search).toBe("");
  });

  it("returns 401 JSON for unauthenticated API requests", async () => {
    configureAuth();
    const response = proxy(request("/api/tasks"));
    expect(response.status).toBe(401);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    await expect(response.json()).resolves.toMatchObject({
      error: { code: "UNAUTHORIZED" },
    });
  });

  it("allows authenticated page and API requests", () => {
    configureAuth();
    const token = validToken();
    expect(isPassThrough(proxy(request("/", token)))).toBe(true);
    expect(isPassThrough(proxy(request("/api/tasks", token)))).toBe(true);
  });

  it("rejects a tampered cookie", () => {
    configureAuth();
    const response = proxy(request("/api/tasks", `${validToken()}x`));
    expect(response.status).toBe(401);
  });

  it("serves /login without a cookie and redirects authenticated users away", () => {
    configureAuth();
    expect(isPassThrough(proxy(request("/login")))).toBe(true);
    const authenticated = proxy(request("/login", validToken()));
    expect(authenticated.status).toBe(307);
    expect(new URL(authenticated.headers.get("location") ?? "").pathname).toBe("/");
  });

  it("keeps login, logout, and open-dev behavior available", () => {
    configureAuth();
    expect(isPassThrough(proxy(request("/api/auth/login")))).toBe(true);
    expect(isPassThrough(proxy(request("/api/auth/logout")))).toBe(true);

    vi.unstubAllEnvs();
    expect(isPassThrough(proxy(request("/")))).toBe(true);
    expect(isPassThrough(proxy(request("/api/tasks")))).toBe(true);
    const login = proxy(request("/login"));
    expect(login.status).toBe(307);
  });

  it("fails closed in production when auth env is missing", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("LIFEOS_PASSWORD", "");
    vi.stubEnv("LIFEOS_SESSION_SECRET", "");

    const page = proxy(request("/"));
    expect(page.status).toBe(307);
    expect(new URL(page.headers.get("location") ?? "").pathname).toBe("/login");

    const api = proxy(request("/api/tasks"));
    expect(api.status).toBe(503);
    await expect(api.json()).resolves.toMatchObject({
      error: { code: "AUTH_NOT_CONFIGURED" },
    });

    expect(isPassThrough(proxy(request("/login")))).toBe(true);
    expect(isPassThrough(proxy(request("/api/auth/login")))).toBe(true);
  });

  it("fails closed when configured with a weak session secret", async () => {
    vi.stubEnv("LIFEOS_PASSWORD", PASSWORD);
    vi.stubEnv("LIFEOS_SESSION_SECRET", "short");
    const response = proxy(request("/api/tasks"));
    expect(response.status).toBe(503);
  });
});
