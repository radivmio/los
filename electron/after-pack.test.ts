import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { copyStandaloneServer } from "../scripts/after-pack.mjs";

const temporaryDirs: string[] = [];

async function tempDir(): Promise<string> {
  const dir = await mkdtemp(path.join(tmpdir(), "lifeos-after-pack-"));
  temporaryDirs.push(dir);
  return dir;
}

afterEach(async () => {
  await Promise.all(
    temporaryDirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })),
  );
});

describe("afterPack server copy", () => {
  it("copies the standalone bundle including root node_modules and replaces stale files", async () => {
    const root = await tempDir();
    const standalone = path.join(root, "standalone");
    const resources = path.join(root, "resources");
    await mkdir(path.join(standalone, "node_modules", "next"), { recursive: true });
    await mkdir(path.join(standalone, ".next", "server"), { recursive: true });
    await writeFile(path.join(standalone, "server.js"), "require('next')");
    await writeFile(
      path.join(standalone, "node_modules", "next", "index.js"),
      "module.exports = {}",
    );
    await writeFile(path.join(standalone, ".next", "server", "page.js"), "page");
    await mkdir(path.join(resources, "app"), { recursive: true });
    await writeFile(path.join(resources, "app", "stale.txt"), "old");

    const destination = await copyStandaloneServer(standalone, resources);

    expect(destination).toBe(path.join(resources, "app"));
    await expect(
      readFile(path.join(destination, "node_modules", "next", "index.js"), "utf8"),
    ).resolves.toBe("module.exports = {}");
    await expect(readFile(path.join(destination, "server.js"), "utf8")).resolves.toBe(
      "require('next')",
    );
    await expect(
      readFile(path.join(destination, ".next", "server", "page.js"), "utf8"),
    ).resolves.toBe("page");
    await expect(readFile(path.join(destination, "stale.txt"), "utf8")).rejects.toThrow();
  });
});
