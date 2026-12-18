import { execSync } from "node:child_process";

function runGit(args: string[]): string | null {
  try {
    const output = execSync(`git ${args.join(" ")}`, {
      cwd: process.cwd(),
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
    return output.length > 0 ? output : null;
  } catch {
    return null;
  }
}

/** Short hash of the current git commit, or "unknown" outside a git checkout. */
export function getCurrentCommit(): string {
  return runGit(["rev-parse", "--short", "HEAD"]) ?? "unknown";
}

/** Current git branch name, "detached" on a detached HEAD, or "unknown" outside git. */
export function getCurrentBranch(): string {
  const branch = runGit(["rev-parse", "--abbrev-ref", "HEAD"]);
  if (!branch) {
    return "unknown";
  }
  return branch === "HEAD" ? "detached" : branch;
}
