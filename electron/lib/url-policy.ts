/** Protocols a shortcut may legitimately use. */
const EXTERNAL_PROTOCOLS = new Set(["http:", "https:", "mailto:", "tel:"]);

export type NavigationDecision =
  | { type: "allow" }
  | { type: "external"; url: string }
  | { type: "deny"; reason: "unparseable-url" | "blocked-protocol" };

/**
 * Decides what the shell should do with a navigation target.
 *
 * Same-origin http(s) stays inside the app; any other http(s) page plus
 * `mailto:` and `tel:` open in the system browser; everything else (including
 * `javascript:`, `data:`, `file:`, and `about:`) is refused outright.
 */
export function classifyNavigation(
  rawUrl: string,
  appOrigin: string,
): NavigationDecision {
  let target: URL;
  let origin: URL;
  try {
    target = new URL(rawUrl);
    origin = new URL(appOrigin);
  } catch {
    return { type: "deny", reason: "unparseable-url" };
  }

  if (!EXTERNAL_PROTOCOLS.has(target.protocol)) {
    return { type: "deny", reason: "blocked-protocol" };
  }

  const isWebPage = target.protocol === "http:" || target.protocol === "https:";
  if (isWebPage && target.origin === origin.origin) {
    return { type: "allow" };
  }

  return { type: "external", url: target.toString() };
}
