/**
 * electron-builder drops any root-level `node_modules` directory when copying
 * `extraResources`, which stripped the Next server's runtime dependencies out
 * of the packaged app. This afterPack hook copies the prepared standalone
 * bundle (server.js, .next, public, node_modules) into the app resources
 * directory directly so the packaged server can resolve `next`.
 */
import { cp, rm } from "node:fs/promises";
import path from "node:path";

export const PACKAGED_SERVER_DIR = "app";

/**
 * Copies a prepared standalone directory into `<resourcesDir>/app`, replacing
 * whatever is there. Returns the destination path.
 */
export async function copyStandaloneServer(standaloneDir, resourcesDir) {
  const destination = path.join(resourcesDir, PACKAGED_SERVER_DIR);
  await rm(destination, { recursive: true, force: true });
  await cp(standaloneDir, destination, { recursive: true });
  return destination;
}

/** electron-builder `afterPack` hook. */
export default async function afterPack(context) {
  const projectDir = context.packager.projectDir;
  const standaloneDir = path.join(projectDir, ".next", "standalone");
  const resourcesDir = context.packager.getResourcesDir(context.appOutDir);
  await copyStandaloneServer(standaloneDir, resourcesDir);
}
