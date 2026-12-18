import { describe, expect, it } from "vitest";
import { classifyNavigation } from "./url-policy";

const ORIGIN = "http://127.0.0.1:4321";

describe("classifyNavigation", () => {
  it("allows same-origin pages", () => {
    expect(classifyNavigation(`${ORIGIN}/tasks?view=week`, ORIGIN)).toEqual({
      type: "allow",
    });
    expect(classifyNavigation(`${ORIGIN}/`, ORIGIN)).toEqual({ type: "allow" });
  });

  it("sends other http and https pages to the system browser", () => {
    expect(classifyNavigation("https://example.com/notes", ORIGIN)).toEqual({
      type: "external",
      url: "https://example.com/notes",
    });
    expect(classifyNavigation("http://localhost:9999/x", ORIGIN)).toEqual({
      type: "external",
      url: "http://localhost:9999/x",
    });
  });

  it("treats a different port on the same host as external", () => {
    expect(classifyNavigation("http://127.0.0.1:9999/", ORIGIN)).toEqual({
      type: "external",
      url: "http://127.0.0.1:9999/",
    });
  });

  it("passes mailto and tel links to the system handler", () => {
    expect(classifyNavigation("mailto:operator@example.com", ORIGIN)).toEqual({
      type: "external",
      url: "mailto:operator@example.com",
    });
    expect(classifyNavigation("tel:+15551234567", ORIGIN)).toEqual({
      type: "external",
      url: "tel:+15551234567",
    });
  });

  it("refuses script, data, file, and about targets", () => {
    for (const url of [
      "javascript:alert(1)",
      "data:text/html,<h1>x</h1>",
      "file:///C:/Windows/System32/calc.exe",
      "about:blank",
    ]) {
      expect(classifyNavigation(url, ORIGIN)).toEqual({
        type: "deny",
        reason: "blocked-protocol",
      });
    }
  });

  it("refuses targets that are not URLs", () => {
    expect(classifyNavigation("not a url", ORIGIN)).toEqual({
      type: "deny",
      reason: "unparseable-url",
    });
  });
});
