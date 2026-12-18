import { afterEach, describe, expect, it, vi } from "vitest";
import {
  getFirebaseAdminApp,
  hasFirebaseAdminCredentials,
  readFirebaseAdminCredentials,
} from "./admin";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("readFirebaseAdminCredentials", () => {
  it("parses a full service account JSON payload and restores newlines", () => {
    const raw = JSON.stringify({
      project_id: "los4-99971",
      client_email: "reader@los4-99971.iam.gserviceaccount.com",
      private_key: "-----BEGIN PRIVATE KEY-----\\nABC\\n-----END PRIVATE KEY-----\\n",
    });
    expect(readFirebaseAdminCredentials({ FIREBASE_SERVICE_ACCOUNT_JSON: raw })).toEqual({
      projectId: "los4-99971",
      clientEmail: "reader@los4-99971.iam.gserviceaccount.com",
      privateKey: "-----BEGIN PRIVATE KEY-----\nABC\n-----END PRIVATE KEY-----\n",
    });
  });

  it("prefers the JSON payload over separate fields", () => {
    const raw = JSON.stringify({
      project_id: "json-project",
      client_email: "json@example.com",
      private_key: "json-key",
    });
    const credentials = readFirebaseAdminCredentials({
      FIREBASE_SERVICE_ACCOUNT_JSON: raw,
      FIREBASE_PROJECT_ID: "env-project",
      FIREBASE_CLIENT_EMAIL: "env@example.com",
      FIREBASE_PRIVATE_KEY: "env-key",
    });
    expect(credentials?.projectId).toBe("json-project");
  });

  it("reads separate fields and converts literal newline escapes", () => {
    expect(
      readFirebaseAdminCredentials({
        FIREBASE_PROJECT_ID: "  los4-99971 ",
        FIREBASE_CLIENT_EMAIL: " reader@example.com ",
        FIREBASE_PRIVATE_KEY: "line1\\nline2",
      }),
    ).toEqual({
      projectId: "los4-99971",
      clientEmail: "reader@example.com",
      privateKey: "line1\nline2",
    });
  });

  it("returns null when credentials are incomplete", () => {
    expect(readFirebaseAdminCredentials({})).toBeNull();
    expect(
      readFirebaseAdminCredentials({
        FIREBASE_PROJECT_ID: "p",
        FIREBASE_CLIENT_EMAIL: "e",
      }),
    ).toBeNull();
    expect(
      readFirebaseAdminCredentials({
        FIREBASE_PROJECT_ID: "p",
        FIREBASE_CLIENT_EMAIL: "e",
        FIREBASE_PRIVATE_KEY: "   ",
      }),
    ).toBeNull();
  });

  it("rejects malformed JSON payloads", () => {
    expect(() =>
      readFirebaseAdminCredentials({ FIREBASE_SERVICE_ACCOUNT_JSON: "{" }),
    ).toThrow(/valid JSON/);
    expect(() =>
      readFirebaseAdminCredentials({ FIREBASE_SERVICE_ACCOUNT_JSON: "[]" }),
    ).toThrow(/JSON object/);
    expect(() =>
      readFirebaseAdminCredentials({
        FIREBASE_SERVICE_ACCOUNT_JSON: JSON.stringify({ project_id: "p" }),
      }),
    ).toThrow(/missing project_id/);
  });

  it("reports whether credentials are available", () => {
    expect(hasFirebaseAdminCredentials({})).toBe(false);
    expect(
      hasFirebaseAdminCredentials({
        FIREBASE_PROJECT_ID: "p",
        FIREBASE_CLIENT_EMAIL: "e",
        FIREBASE_PRIVATE_KEY: "k",
      }),
    ).toBe(true);
  });
});

describe("getFirebaseAdminApp", () => {
  it("throws a clear configuration error when credentials are absent", () => {
    vi.stubEnv("FIREBASE_SERVICE_ACCOUNT_JSON", "");
    vi.stubEnv("FIREBASE_PROJECT_ID", "");
    vi.stubEnv("FIREBASE_CLIENT_EMAIL", "");
    vi.stubEnv("FIREBASE_PRIVATE_KEY", "");
    expect(() => getFirebaseAdminApp()).toThrow(/credentials are not configured/);
  });
});
