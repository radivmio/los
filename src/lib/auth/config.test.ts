import { describe, expect, it } from "vitest";
import {
  DEFAULT_SESSION_TTL_SECONDS,
  MIN_SESSION_SECRET_LENGTH,
  readAuthState,
} from "./config";

const STRONG_SECRET = "s".repeat(MIN_SESSION_SECRET_LENGTH);
const PASSWORD = "open sesame please";

describe("readAuthState", () => {
  it("is configured when password and secret are present", () => {
    const state = readAuthState({
      NODE_ENV: "production",
      LIFEOS_PASSWORD: `  ${PASSWORD}  `,
      LIFEOS_SESSION_SECRET: ` ${STRONG_SECRET} `,
    });
    expect(state).toEqual({
      status: "configured",
      config: {
        password: PASSWORD,
        sessionSecret: STRONG_SECRET,
        sessionTtlSeconds: DEFAULT_SESSION_TTL_SECONDS,
      },
    });
  });

  it("accepts a positive integer session TTL", () => {
    const state = readAuthState({
      LIFEOS_PASSWORD: PASSWORD,
      LIFEOS_SESSION_SECRET: STRONG_SECRET,
      LIFEOS_SESSION_TTL_SECONDS: "3600",
    });
    expect(state.status).toBe("configured");
    if (state.status === "configured") {
      expect(state.config.sessionTtlSeconds).toBe(3600);
    }
  });

  it.each(["0", "-5", "1.5", "abc", "   "])(
    "falls back to the default TTL for %j",
    (value) => {
      const state = readAuthState({
        LIFEOS_PASSWORD: PASSWORD,
        LIFEOS_SESSION_SECRET: STRONG_SECRET,
        LIFEOS_SESSION_TTL_SECONDS: value,
      });
      expect(state.status).toBe("configured");
      if (state.status === "configured") {
        expect(state.config.sessionTtlSeconds).toBe(DEFAULT_SESSION_TTL_SECONDS);
      }
    },
  );

  it("is open in non-production when nothing is configured", () => {
    expect(readAuthState({ NODE_ENV: "development" })).toEqual({
      status: "open-dev",
    });
    expect(readAuthState({ NODE_ENV: "test" })).toEqual({ status: "open-dev" });
  });

  it("fails closed in production when nothing is configured", () => {
    const state = readAuthState({ NODE_ENV: "production" });
    expect(state.status).toBe("unconfigured");
    if (state.status === "unconfigured") {
      expect(state.reason).toContain("LIFEOS_PASSWORD");
    }
  });

  it("fails closed when only one credential is set", () => {
    expect(
      readAuthState({ NODE_ENV: "development", LIFEOS_PASSWORD: PASSWORD }).status,
    ).toBe("unconfigured");
    expect(
      readAuthState({ NODE_ENV: "development", LIFEOS_SESSION_SECRET: STRONG_SECRET })
        .status,
    ).toBe("unconfigured");
  });

  it("rejects a short session secret", () => {
    const state = readAuthState({
      LIFEOS_PASSWORD: PASSWORD,
      LIFEOS_SESSION_SECRET: "short",
    });
    expect(state.status).toBe("unconfigured");
    if (state.status === "unconfigured") {
      expect(state.reason).toContain(String(MIN_SESSION_SECRET_LENGTH));
    }
  });
});
