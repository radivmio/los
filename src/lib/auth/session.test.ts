import { describe, expect, it } from "vitest";
import {
  createSessionToken,
  readCookieValue,
  serializeClearedSessionCookie,
  serializeSessionCookie,
  verifyPassword,
  verifySessionToken,
} from "./session";

const SECRET = "a-very-long-session-secret-at-least-32-chars";
const NOW = Date.UTC(2026, 11, 18, 12, 0, 0);

describe("session tokens", () => {
  it("creates a token that verifies before it expires", () => {
    const token = createSessionToken(NOW, 3600, SECRET);
    expect(verifySessionToken(token, NOW, SECRET)).toBe(true);
    expect(verifySessionToken(token, NOW + 3599 * 1000, SECRET)).toBe(true);
  });

  it("rejects an expired token", () => {
    const token = createSessionToken(NOW, 60, SECRET);
    expect(verifySessionToken(token, NOW + 60 * 1000, SECRET)).toBe(false);
    expect(verifySessionToken(token, NOW + 61 * 1000, SECRET)).toBe(false);
  });

  it("rejects a token signed with another secret", () => {
    const token = createSessionToken(NOW, 3600, SECRET);
    expect(verifySessionToken(token, NOW, `${SECRET}-other`)).toBe(false);
  });

  it("rejects a tampered payload or signature", () => {
    const token = createSessionToken(NOW, 3600, SECRET);
    const [payload, signature] = token.split(".");
    const forgedPayload = Buffer.from(
      JSON.stringify({ iat: 0, exp: 9999999999 }),
      "utf8",
    ).toString("base64url");
    expect(verifySessionToken(`${forgedPayload}.${signature}`, NOW, SECRET)).toBe(false);
    expect(verifySessionToken(`${payload}.x${signature.slice(1)}`, NOW, SECRET)).toBe(false);
  });

  it.each([null, undefined, "", "abc", "a.b.c", ".sig", "payload.", "a".repeat(3000)])(
    "rejects malformed token %j",
    (token) => {
      expect(
        verifySessionToken(token as string | null | undefined, NOW, SECRET),
      ).toBe(false);
    },
  );

  it("rejects a signed payload with non-numeric expiry", () => {
    const encoded = Buffer.from(JSON.stringify({ iat: 1, exp: "never" }), "utf8").toString(
      "base64url",
    );
    const token = createSessionToken(NOW, 3600, SECRET);
    const signature = token.split(".")[1];
    expect(verifySessionToken(`${encoded}.${signature}`, NOW, SECRET)).toBe(false);
  });
});

describe("verifyPassword", () => {
  it("accepts the configured password and rejects other values", () => {
    expect(verifyPassword("correct horse", "correct horse")).toBe(true);
    expect(verifyPassword("correct horse", "correct horse ")).toBe(false);
    expect(verifyPassword("", "correct horse")).toBe(false);
    expect(verifyPassword("anything", "")).toBe(false);
  });
});

describe("cookie helpers", () => {
  it("serializes an HttpOnly Lax session cookie with optional Secure", () => {
    expect(serializeSessionCookie("tok", { secure: false, maxAgeSeconds: 60 })).toBe(
      "lifeos_session=tok; Path=/; HttpOnly; SameSite=Lax; Max-Age=60",
    );
    expect(serializeSessionCookie("tok", { secure: true, maxAgeSeconds: 60 })).toBe(
      "lifeos_session=tok; Path=/; HttpOnly; SameSite=Lax; Max-Age=60; Secure",
    );
  });

  it("clears the session cookie", () => {
    expect(serializeClearedSessionCookie(false)).toBe(
      "lifeos_session=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0",
    );
  });

  it("reads and decodes a named cookie from a header", () => {
    expect(readCookieValue("other=1; lifeos_session=a%2Eb; theme=dark", "lifeos_session")).toBe(
      "a.b",
    );
    expect(readCookieValue("other=1", "lifeos_session")).toBeNull();
    expect(readCookieValue("", "lifeos_session")).toBeNull();
    expect(readCookieValue(null, "lifeos_session")).toBeNull();
  });
});
