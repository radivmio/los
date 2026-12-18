import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SettingsRepository } from "@/lib/data/settings-repository";
import { createInMemorySettingsRepository } from "@/test/support/in-memory-settings-repository";
import { GET as getSettingsRoute, PUT as putSettingsRoute } from "./route";

const mocks = vi.hoisted(() => ({
  repository: null as SettingsRepository | null,
}));

vi.mock("@/lib/data/settings-store", () => ({
  getSettingsRepository: () => {
    if (mocks.repository === null) {
      throw new Error("Test repository was not initialised.");
    }
    return mocks.repository;
  },
}));

beforeEach(() => {
  mocks.repository = createInMemorySettingsRepository();
});

const DEFAULT_ORDER = ["home", "shortcuts", "people", "tasks", "projects", "notes", "calendar"];

function jsonRequest(method: string, body?: unknown): Request {
  return new Request("http://localhost/api/settings", {
    method,
    headers: { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

describe("settings API", () => {
  it("returns defaults before anything is saved", async () => {
    const response = await getSettingsRoute();
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      settings: { hiddenFeatures: [], featureOrder: DEFAULT_ORDER, updatedAt: null },
    });
  });

  it("saves hidden features and returns them on the next read", async () => {
    const put = await putSettingsRoute(
      jsonRequest("PUT", { hiddenFeatures: ["tasks", "tasks"] }),
    );
    expect(put.status).toBe(200);
    const body = await put.json();
    expect(body.settings.hiddenFeatures).toEqual(["tasks"]);
    expect(body.settings.featureOrder).toEqual(DEFAULT_ORDER);
    expect(typeof body.settings.updatedAt).toBe("string");

    const get = await getSettingsRoute();
    await expect(get.json()).resolves.toEqual({ settings: body.settings });
  });

  it("saves a reordered feature list", async () => {
    const order = ["calendar", "tasks", "home", "shortcuts", "people", "projects", "notes"];
    const put = await putSettingsRoute(
      jsonRequest("PUT", { hiddenFeatures: ["people"], featureOrder: order }),
    );
    expect(put.status).toBe(200);
    const body = await put.json();
    expect(body.settings.featureOrder).toEqual(order);
    expect(body.settings.hiddenFeatures).toEqual(["people"]);

    const get = await getSettingsRoute();
    await expect(get.json()).resolves.toEqual({ settings: body.settings });
  });

  it("restores features by saving an empty list", async () => {
    await putSettingsRoute(jsonRequest("PUT", { hiddenFeatures: ["people", "tasks"] }));
    const restored = await putSettingsRoute(jsonRequest("PUT", { hiddenFeatures: [] }));
    expect(restored.status).toBe(200);
    await expect(restored.json()).resolves.toMatchObject({
      settings: { hiddenFeatures: [] },
    });
  });

  it("rejects invalid bodies with field errors", async () => {
    const response = await putSettingsRoute(
      jsonRequest("PUT", { hiddenFeatures: ["billing"] }),
    );
    expect(response.status).toBe(400);
    const body = await response.json();
    expect(body.error.code).toBe("VALIDATION_ERROR");
    expect(body.error.fields.hiddenFeatures).toMatch(/billing/);
  });

  it("rejects a repeated feature order with a field error", async () => {
    const response = await putSettingsRoute(
      jsonRequest("PUT", { hiddenFeatures: [], featureOrder: ["home", "home"] }),
    );
    expect(response.status).toBe(400);
    const body = await response.json();
    expect(body.error.code).toBe("VALIDATION_ERROR");
    expect(body.error.fields.featureOrder).toMatch(/repeat/);
  });

  it("rejects malformed JSON", async () => {
    const response = await putSettingsRoute(
      new Request("http://localhost/api/settings", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: "{ nope",
      }),
    );
    expect(response.status).toBe(400);
    expect((await response.json()).error.code).toBe("INVALID_JSON");
  });

  it("returns a 500 envelope when storage fails", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.spyOn(mocks.repository!, "get").mockRejectedValueOnce(new Error("Firestore down"));

    const response = await getSettingsRoute();
    expect(response.status).toBe(500);
    expect((await response.json()).error.code).toBe("INTERNAL_ERROR");
    expect(errorSpy).toHaveBeenCalled();
  });
});
