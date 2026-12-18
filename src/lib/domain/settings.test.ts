import { describe, expect, it } from "vitest";
import { ValidationError } from "./errors";
import {
  DEFAULT_FEATURE_ORDER,
  FEATURES,
  FEATURE_IDS,
  featureForPath,
  isFeatureId,
  orderFeatures,
  parseWorkspaceSettingsDraft,
} from "./settings";

const DEFAULT_ORDER = ["home", "shortcuts", "people", "tasks", "projects", "notes", "calendar"];

describe("settings domain", () => {
  it("defines every feature with routes", () => {
    expect(FEATURE_IDS).toEqual([
      "home",
      "shortcuts",
      "people",
      "tasks",
      "projects",
      "notes",
      "calendar",
    ]);
    expect(FEATURES.map((feature) => feature.id)).toEqual([
      "home",
      "shortcuts",
      "people",
      "tasks",
      "projects",
      "notes",
      "calendar",
    ]);
    expect(featureForPath("/")).toMatchObject({ id: "home" });
    expect(featureForPath("/shortcuts")).toMatchObject({ id: "shortcuts" });
    expect(featureForPath("/shortcuts/new")).toMatchObject({ id: "shortcuts" });
    expect(featureForPath("/people")).toMatchObject({ id: "people" });
    expect(featureForPath("/people/abc")).toMatchObject({ id: "people" });
    expect(featureForPath("/tasks")).toMatchObject({ id: "tasks" });
    expect(featureForPath("/tasks/abc")).toMatchObject({ id: "tasks" });
    expect(featureForPath("/projects")).toMatchObject({ id: "projects" });
    expect(featureForPath("/projects/abc")).toMatchObject({ id: "projects" });
    expect(featureForPath("/notes")).toMatchObject({ id: "notes" });
    expect(featureForPath("/notes/abc")).toMatchObject({ id: "notes" });
    expect(featureForPath("/calendar")).toMatchObject({ id: "calendar" });
    expect(featureForPath("/calendar/2026-12")).toMatchObject({ id: "calendar" });
    expect(featureForPath("/settings")).toBeNull();
  });

  it("labels the root feature Home and keeps Shortcuts as its own tab", () => {
    expect(FEATURES.find((feature) => feature.id === "home")?.name).toBe("Home");
    expect(FEATURES.find((feature) => feature.id === "home")?.href).toBe("/");
    expect(FEATURES.find((feature) => feature.id === "shortcuts")?.name).toBe("Shortcuts");
    expect(FEATURES.find((feature) => feature.id === "shortcuts")?.href).toBe("/shortcuts");
  });

  it("recognizes feature ids", () => {
    expect(isFeatureId("home")).toBe(true);
    expect(isFeatureId("shortcuts")).toBe(true);
    expect(isFeatureId("people")).toBe(true);
    expect(isFeatureId("tasks")).toBe(true);
    expect(isFeatureId("projects")).toBe(true);
    expect(isFeatureId("notes")).toBe(true);
    expect(isFeatureId("calendar")).toBe(true);
    expect(isFeatureId("settings")).toBe(false);
    expect(isFeatureId(null)).toBe(false);
  });

  it("normalizes a settings draft and de-duplicates hidden features", () => {
    expect(
      parseWorkspaceSettingsDraft({ hiddenFeatures: ["tasks", "people", "tasks"] }),
    ).toEqual({ hiddenFeatures: ["tasks", "people"], featureOrder: DEFAULT_ORDER });
    expect(parseWorkspaceSettingsDraft({ hiddenFeatures: [] })).toEqual({
      hiddenFeatures: [],
      featureOrder: DEFAULT_ORDER,
    });
  });

  it("keeps a full custom order and appends missing features", () => {
    expect(DEFAULT_FEATURE_ORDER).toEqual(DEFAULT_ORDER);
    expect(orderFeatures(["calendar", "tasks", "home", "people"])).toEqual([
      "calendar",
      "tasks",
      "home",
      "people",
      "shortcuts",
      "projects",
      "notes",
    ]);
    expect(orderFeatures(["tasks", "tasks"])).toEqual([
      "tasks",
      "home",
      "shortcuts",
      "people",
      "projects",
      "notes",
      "calendar",
    ]);
    expect(
      parseWorkspaceSettingsDraft({
        hiddenFeatures: [],
        featureOrder: ["calendar", "home"],
      }),
    ).toEqual({
      hiddenFeatures: [],
      featureOrder: [
        "calendar",
        "home",
        "shortcuts",
        "people",
        "tasks",
        "projects",
        "notes",
      ],
    });
  });

  it("rejects a repeated or unknown feature order", () => {
    expect(() =>
      parseWorkspaceSettingsDraft({ hiddenFeatures: [], featureOrder: ["home", "home"] }),
    ).toThrow(ValidationError);
    expect(() =>
      parseWorkspaceSettingsDraft({ hiddenFeatures: [], featureOrder: ["billing"] }),
    ).toThrow(ValidationError);
    expect(() =>
      parseWorkspaceSettingsDraft({ hiddenFeatures: [], featureOrder: "home" }),
    ).toThrow(ValidationError);
  });

  it("rejects a missing list and unknown feature ids", () => {
    expect(() => parseWorkspaceSettingsDraft({})).toThrow(ValidationError);
    expect(() => parseWorkspaceSettingsDraft(null)).toThrow(ValidationError);
    try {
      parseWorkspaceSettingsDraft({ hiddenFeatures: ["tasks", "billing"] });
      throw new Error("Expected a ValidationError");
    } catch (error) {
      expect(error).toBeInstanceOf(ValidationError);
      expect((error as ValidationError).fields.hiddenFeatures).toMatch(/billing/);
    }
  });
});
