import path from "node:path";
import { describe, expect, it } from "vitest";
import { PACKAGED_SERVER_DIR, resolveServerEntry, STANDALONE_DIR } from "./paths";

describe("resolveServerEntry", () => {
  it("uses the project's standalone output while unpackaged", () => {
    const entry = resolveServerEntry({
      isPackaged: false,
      appPath: path.join("/repo"),
      resourcesPath: path.join("/electron", "resources"),
    });
    expect(entry).toBe(path.join("/repo", STANDALONE_DIR, "server.js"));
  });

  it("uses the extraResources folder when packaged", () => {
    const entry = resolveServerEntry({
      isPackaged: true,
      appPath: path.join("/electron", "resources", "app.asar"),
      resourcesPath: path.join("/electron", "resources"),
    });
    expect(entry).toBe(
      path.join("/electron", "resources", PACKAGED_SERVER_DIR, "server.js"),
    );
  });
});
