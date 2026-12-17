import { afterEach, describe, expect, it, vi } from "vitest";
import { firebaseConfig } from "./config";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe("firebaseConfig", () => {
  it("points at the los4-99971 Firebase project by default", () => {
    expect(firebaseConfig).toEqual({
      apiKey: "AIzaSyCTMhK_n19fKkQtcuvBhWw10nOdtjQM1Wo",
      authDomain: "los4-99971.firebaseapp.com",
      projectId: "los4-99971",
      storageBucket: "los4-99971.firebasestorage.app",
      messagingSenderId: "511277360905",
      appId: "1:511277360905:web:303bd368778989913c15d8",
      measurementId: "G-0SF46KD808",
    });
  });

  it("lets NEXT_PUBLIC_FIREBASE_* variables override the defaults", async () => {
    vi.resetModules();
    vi.stubEnv("NEXT_PUBLIC_FIREBASE_PROJECT_ID", "other-project");
    vi.stubEnv("NEXT_PUBLIC_FIREBASE_API_KEY", "  test-key  ");

    const { firebaseConfig: overridden } = await import("./config");

    expect(overridden.projectId).toBe("other-project");
    expect(overridden.apiKey).toBe("test-key");
    expect(overridden.authDomain).toBe("los4-99971.firebaseapp.com");
  });

  it("falls back to the default when an override is blank", async () => {
    vi.resetModules();
    vi.stubEnv("NEXT_PUBLIC_FIREBASE_PROJECT_ID", "   ");

    const { firebaseConfig: blank } = await import("./config");

    expect(blank.projectId).toBe("los4-99971");
  });
});
