import path from "node:path";

/** Folder name used by electron-builder's `extraResources` for the server. */
export const PACKAGED_SERVER_DIR = "app";

/** Where `next build` with `output: "standalone"` writes the server. */
export const STANDALONE_DIR = path.join(".next", "standalone");

export interface ServerEntryInput {
  isPackaged: boolean;
  /** `app.getAppPath()` — the project root while unpackaged. */
  appPath: string;
  /** `process.resourcesPath` — where `extraResources` land when packaged. */
  resourcesPath: string;
}

/** Absolute path to the generated `server.js` for the current run mode. */
export function resolveServerEntry(input: ServerEntryInput): string {
  const dir = input.isPackaged
    ? path.join(input.resourcesPath, PACKAGED_SERVER_DIR)
    : path.join(input.appPath, STANDALONE_DIR);
  return path.join(dir, "server.js");
}
