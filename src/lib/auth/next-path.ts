/**
 * Keeps post-login redirects on this site: only single-slash relative paths are
 * accepted, and the login page itself is never used as a destination.
 */
export function sanitizeNextPath(value: unknown): string {
  if (typeof value !== "string") {
    return "/";
  }
  if (!value.startsWith("/") || value.startsWith("//") || value.includes("\\")) {
    return "/";
  }
  if (/[\u0000-\u001f\u007f]/.test(value)) {
    return "/";
  }
  if (value === "/login" || value.startsWith("/login?") || value.startsWith("/login#")) {
    return "/";
  }
  return value;
}
