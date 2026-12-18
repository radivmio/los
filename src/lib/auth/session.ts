import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { SESSION_COOKIE_NAME } from "./config";

export interface SessionPayload {
  iat: number;
  exp: number;
}

const MAX_TOKEN_LENGTH = 2048;

function signPayload(encodedPayload: string, secret: string): string {
  return createHmac("sha256", secret).update(encodedPayload).digest("base64url");
}

/** Builds an HMAC-signed session token containing issued-at and expiry times. */
export function createSessionToken(
  nowMs: number,
  ttlSeconds: number,
  secret: string,
): string {
  const issuedAt = Math.floor(nowMs / 1000);
  const payload: SessionPayload = { iat: issuedAt, exp: issuedAt + ttlSeconds };
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  return `${encoded}.${signPayload(encoded, secret)}`;
}

/** Verifies signature and expiry in constant time for the signature check. */
export function verifySessionToken(
  token: string | null | undefined,
  nowMs: number,
  secret: string,
): boolean {
  if (typeof token !== "string" || token.length === 0 || token.length > MAX_TOKEN_LENGTH) {
    return false;
  }
  const parts = token.split(".");
  if (parts.length !== 2) {
    return false;
  }
  const [encoded, providedSignature] = parts;
  if (encoded.length === 0 || providedSignature.length === 0) {
    return false;
  }
  const expectedSignature = signPayload(encoded, secret);
  const providedBuffer = Buffer.from(providedSignature, "utf8");
  const expectedBuffer = Buffer.from(expectedSignature, "utf8");
  if (providedBuffer.length !== expectedBuffer.length) {
    return false;
  }
  if (!timingSafeEqual(providedBuffer, expectedBuffer)) {
    return false;
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8"));
  } catch {
    return false;
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    return false;
  }
  const { iat, exp } = parsed as Record<string, unknown>;
  if (
    typeof iat !== "number" ||
    typeof exp !== "number" ||
    !Number.isFinite(iat) ||
    !Number.isFinite(exp)
  ) {
    return false;
  }
  return exp > Math.floor(nowMs / 1000);
}

/** Compares a candidate password against the configured password in constant time. */
export function verifyPassword(candidate: string, expected: string): boolean {
  if (candidate.length === 0 || expected.length === 0) {
    return false;
  }
  const candidateDigest = createHash("sha256").update(candidate, "utf8").digest();
  const expectedDigest = createHash("sha256").update(expected, "utf8").digest();
  return timingSafeEqual(candidateDigest, expectedDigest);
}

export function readCookieValue(
  cookieHeader: string | null | undefined,
  name: string,
): string | null {
  if (cookieHeader === null || cookieHeader === undefined || cookieHeader.length === 0) {
    return null;
  }
  for (const part of cookieHeader.split(";")) {
    const separator = part.indexOf("=");
    if (separator === -1) {
      continue;
    }
    const key = part.slice(0, separator).trim();
    if (key !== name) {
      continue;
    }
    const rawValue = part.slice(separator + 1).trim();
    try {
      return decodeURIComponent(rawValue);
    } catch {
      return rawValue;
    }
  }
  return null;
}

export interface SessionCookieOptions {
  secure: boolean;
  maxAgeSeconds: number;
}

export function serializeSessionCookie(
  token: string,
  options: SessionCookieOptions,
): string {
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${options.maxAgeSeconds}`,
  ];
  if (options.secure) {
    parts.push("Secure");
  }
  return parts.join("; ");
}

export function serializeClearedSessionCookie(secure: boolean): string {
  return serializeSessionCookie("", { secure, maxAgeSeconds: 0 });
}
