import { describe, expect, it } from "vitest";
import { buildServerEnv, SERVER_HOST } from "./server-env";

describe("buildServerEnv", () => {
  it("sets the port, host, and production mode", () => {
    const env = buildServerEnv({}, 4123);
    expect(env.PORT).toBe("4123");
    expect(env.HOSTNAME).toBe(SERVER_HOST);
    expect(env.NODE_ENV).toBe("production");
  });

  it("runs the Electron binary as a plain Node process", () => {
    const env = buildServerEnv({}, 4123);
    expect(env.ELECTRON_RUN_AS_NODE).toBe("1");
  });

  it("keeps unrelated variables from the parent environment", () => {
    const env = buildServerEnv(
      { NEXT_PUBLIC_FIREBASE_PROJECT_ID: "los4-99971", PORT: "3000" },
      5000,
    );
    expect(env.NEXT_PUBLIC_FIREBASE_PROJECT_ID).toBe("los4-99971");
    expect(env.PORT).toBe("5000");
  });

  it("accepts an explicit hostname", () => {
    const env = buildServerEnv({}, 1234, "127.0.0.1");
    expect(env.HOSTNAME).toBe("127.0.0.1");
  });
});
