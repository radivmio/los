import { execSync } from "node:child_process";

/** Short hash of the current git commit, or "unknown" outside a git checkout. */
export function getCurrentCommit(): string {
  try {
    const output = execSync("git rev-parse --short HEAD", {
      cwd: process.cwd(),
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
    return output.length > 0 ? output : "unknown";
  } catch {
    return "unknown";
  }
}
