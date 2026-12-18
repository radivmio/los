import { createLoginThrottle } from "@/lib/auth/throttle";
import { getAuthState } from "@/lib/auth/config";
import {
  createSessionToken,
  serializeSessionCookie,
  verifyPassword,
} from "@/lib/auth/session";

export const dynamic = "force-dynamic";

const throttle = createLoginThrottle({
  maxAttempts: 5,
  windowMs: 15 * 60 * 1000,
});

function clientKey(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded !== null && forwarded.trim().length > 0) {
    return forwarded.split(",")[0].trim();
  }
  const realIp = request.headers.get("x-real-ip");
  if (realIp !== null && realIp.trim().length > 0) {
    return realIp.trim();
  }
  return "local";
}

function jsonError(
  status: number,
  code: string,
  message: string,
  headers?: Record<string, string>,
): Response {
  return Response.json(
    { error: { code, message } },
    { status, headers: { "Cache-Control": "no-store", ...headers } },
  );
}

export async function POST(request: Request): Promise<Response> {
  const state = getAuthState();
  if (state.status !== "configured") {
    return jsonError(
      503,
      "AUTH_NOT_CONFIGURED",
      "Authentication is not configured on the server.",
    );
  }

  const key = clientKey(request);
  const retryAfterSeconds = throttle.retryAfterSeconds(key, Date.now());
  if (retryAfterSeconds > 0) {
    return jsonError(
      429,
      "TOO_MANY_ATTEMPTS",
      "Too many sign-in attempts. Try again later.",
      { "Retry-After": String(retryAfterSeconds) },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError(400, "INVALID_JSON", "Request body must be valid JSON.");
  }
  const password =
    typeof body === "object" && body !== null && !Array.isArray(body)
      ? (body as Record<string, unknown>).password
      : undefined;
  if (typeof password !== "string" || password.length === 0) {
    throttle.recordFailure(key, Date.now());
    return jsonError(400, "VALIDATION_ERROR", "Password is required.");
  }

  if (!verifyPassword(password, state.config.password)) {
    throttle.recordFailure(key, Date.now());
    return jsonError(401, "INVALID_CREDENTIALS", "Incorrect password.");
  }

  throttle.reset(key);
  const now = Date.now();
  const token = createSessionToken(
    now,
    state.config.sessionTtlSeconds,
    state.config.sessionSecret,
  );
  const cookie = serializeSessionCookie(token, {
    secure: process.env.NODE_ENV === "production",
    maxAgeSeconds: state.config.sessionTtlSeconds,
  });
  return Response.json(
    { ok: true },
    {
      status: 200,
      headers: { "Set-Cookie": cookie, "Cache-Control": "no-store" },
    },
  );
}
