import { execSync } from "node:child_process";

let cachedCommit: string | null = null;

/** Short hash of the current git commit, or "unknown" outside a git checkout. */
export function getCurrentCommit(): string {
  if (cachedCommit !== null) {
    return cachedCommit;
  }
  try {
    const output = execSync("git rev-parse --short HEAD", {
      cwd: process.cwd(),
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
    cachedCommit = output.length > 0 ? output : "unknown";
  } catch {
    cachedCommit = "unknown";
  }
  return cachedCommit;
}
