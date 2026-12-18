/**
 * Prepares everything the Electron shell needs:
 *   1. `next build` with `output: "standalone"`
 *   2. copy `.next/static` and `public` into the standalone folder
 *   3. compile the main/preload processes to `dist-electron`
 *
 * Run directly with `node scripts/build-electron.mjs`.
 */
import { execFileSync } from "node:child_process";
import { access, cp, rm } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";

const root = process.cwd();
const require = createRequire(import.meta.url);
const standaloneDir = path.join(root, ".next", "standalone");
const distDir = path.join(root, "dist-electron");

function run(script, args) {
  execFileSync(process.execPath, [script, ...args], {
    cwd: root,
    stdio: "inherit",
  });
}

function packageBin(packageName, relativePath) {
  return require.resolve(`${packageName}/${relativePath}`);
}

async function exists(target) {
  try {
    await access(target);
    return true;
  } catch {
    return false;
  }
}

console.log("[lifeos] building the Next app");
run(packageBin("next", "dist/bin/next"), ["build"]);

if (!(await exists(path.join(standaloneDir, "server.js")))) {
  throw new Error(
    "next build did not produce .next/standalone/server.js — check that next.config.ts sets output: \"standalone\".",
  );
}

console.log("[lifeos] copying static assets into the standalone bundle");
await cp(
  path.join(root, ".next", "static"),
  path.join(standaloneDir, ".next", "static"),
  { recursive: true },
);

if (await exists(path.join(root, "public"))) {
  await cp(path.join(root, "public"), path.join(standaloneDir, "public"), {
    recursive: true,
  });
}

console.log("[lifeos] compiling the Electron main process");
await rm(distDir, { recursive: true, force: true });
run(packageBin("typescript", "bin/tsc"), ["-p", "electron/tsconfig.json"]);

console.log("[lifeos] ready — start it with `npx electron .`");
