import { describe, expect, it } from "vitest";
import { sanitizeNextPath } from "./next-path";

describe("sanitizeNextPath", () => {
  it("keeps safe single-slash site paths", () => {
    expect(sanitizeNextPath("/")).toBe("/");
    expect(sanitizeNextPath("/tasks")).toBe("/tasks");
    expect(sanitizeNextPath("/people/abc?tab=rubric")).toBe("/people/abc?tab=rubric");
  });

  it.each([
    undefined,
    null,
    42,
    "",
    "tasks",
    "https://evil.example",
    "//evil.example",
    "/\\evil.example",
    "/login",
    "/login?next=/tasks",
    "/login#form",
  ])("replaces unsafe or looping value %j with /", (value) => {
    expect(sanitizeNextPath(value)).toBe("/");
  });

  it("rejects control characters", () => {
    expect(sanitizeNextPath("/tasks\nLocation: x")).toBe("/");
    expect(sanitizeNextPath("/tasks\u0000")).toBe("/");
  });
});
