import { describe, expect, it } from "vitest";
import { ValidationError } from "./errors";
import {
  FEATURES,
  FEATURE_IDS,
  featureForPath,
  isFeatureId,
  parseWorkspaceSettingsDraft,
} from "./settings";

describe("settings domain", () => {
  it("defines every feature with routes", () => {
    expect(FEATURE_IDS).toEqual(["home", "people", "tasks", "calendar"]);
    expect(FEATURES.map((feature) => feature.id)).toEqual([
      "home",
      "people",
      "tasks",
      "calendar",
    ]);
    expect(featureForPath("/")).toMatchObject({ id: "home" });
    expect(featureForPath("/people")).toMatchObject({ id: "people" });
    expect(featureForPath("/people/abc")).toMatchObject({ id: "people" });
    expect(featureForPath("/tasks")).toMatchObject({ id: "tasks" });
    expect(featureForPath("/tasks/abc")).toMatchObject({ id: "tasks" });
    expect(featureForPath("/calendar")).toMatchObject({ id: "calendar" });
    expect(featureForPath("/calendar/2026-12")).toMatchObject({ id: "calendar" });
    expect(featureForPath("/settings")).toBeNull();
  });

  it("recognizes feature ids", () => {
    expect(isFeatureId("home")).toBe(true);
    expect(isFeatureId("people")).toBe(true);
    expect(isFeatureId("tasks")).toBe(true);
    expect(isFeatureId("calendar")).toBe(true);
    expect(isFeatureId("settings")).toBe(false);
    expect(isFeatureId(null)).toBe(false);
  });

  it("normalizes a settings draft and de-duplicates hidden features", () => {
    expect(
      parseWorkspaceSettingsDraft({ hiddenFeatures: ["tasks", "people", "tasks"] }),
    ).toEqual({ hiddenFeatures: ["tasks", "people"] });
    expect(parseWorkspaceSettingsDraft({ hiddenFeatures: [] })).toEqual({
      hiddenFeatures: [],
    });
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
