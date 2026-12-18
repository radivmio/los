"use client";

import { useState } from "react";
import Link, { useLinkStatus } from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  DEFAULT_FEATURE_ORDER,
  FEATURES,
  orderFeatures,
  type FeatureDefinition,
  type FeatureId,
} from "@/lib/domain/settings";
import { useWorkspaceSettings } from "./WorkspaceSettingsProvider";

interface SidebarProps {
  hiddenFeatures?: FeatureId[];
  featureOrder?: FeatureId[];
  branch?: string;
  commit?: string;
  authEnabled?: boolean;
}

/**
 * Small pulsing dot shown inside the clicked nav link while its route render
 * is in flight. Sits inside the Link so useLinkStatus can report pending state.
 */
function NavPendingHint() {
  const { pending } = useLinkStatus();
  return (
    <span
      className={`nav__pending${pending ? " nav__pending--active" : ""}`}
      data-pending={pending ? "true" : "false"}
      aria-hidden="true"
    />
  );
}

const NAV_ICONS: Record<FeatureId, React.ReactNode> = {
  home: (
    <>
      <rect x="3.5" y="3.5" width="7" height="7" rx="1.5" />
      <rect x="13.5" y="3.5" width="7" height="7" rx="1.5" />
      <rect x="3.5" y="13.5" width="7" height="7" rx="1.5" />
      <rect x="13.5" y="13.5" width="7" height="7" rx="1.5" />
    </>
  ),
  people: (
    <>
      <path d="M16 20v-1.5a3.5 3.5 0 0 0-3.5-3.5h-5A3.5 3.5 0 0 0 4 18.5V20" />
      <circle cx="10" cy="8" r="3.2" />
      <path d="M20 20v-1.4a3.4 3.4 0 0 0-2.6-3.3" />
      <path d="M15.4 5.2a3.2 3.2 0 0 1 0 5.6" />
    </>
  ),
  tasks: (
    <>
      <path d="M4 13h4l1.6 2.2h4.8L16 13h4" />
      <path d="M5.6 5h12.8L20 13v5a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-5z" />
    </>
  ),
  notes: (
    <>
      <path d="M5 3.5h14v10.5l-5 6H5z" />
      <path d="M14 20v-6h5" />
      <path d="M8.5 8h7" />
      <path d="M8.5 12h4.5" />
    </>
  ),
  calendar: (
    <>
      <rect x="3.5" y="5" width="17" height="15" rx="2.5" />
      <path d="M3.5 9.5h17" />
      <path d="M8 3v4" />
      <path d="M16 3v4" />
    </>
  ),
};

function isActive(pathname: string, feature: FeatureDefinition): boolean {
  return (
    feature.exactPaths.includes(pathname) ||
    feature.matchPrefixes.some(
      (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
    )
  );
}

export function Sidebar({
  hiddenFeatures = [],
  featureOrder = [...DEFAULT_FEATURE_ORDER],
  branch = "unknown",
  commit = "unknown",
  authEnabled = false,
}: SidebarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [signingOut, setSigningOut] = useState(false);

  async function handleSignOut() {
    if (signingOut) {
      return;
    }
    setSigningOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } catch {
      // Clearing the cookie client-side is best-effort; still land on login.
    }
    router.replace("/login");
    router.refresh();
  }
  const workspaceSettings = useWorkspaceSettings();
  const activeHiddenFeatures = workspaceSettings?.hiddenFeatures ?? hiddenFeatures;
  const activeFeatureOrder = workspaceSettings?.featureOrder ?? featureOrder;
  const settingsActive = pathname === "/settings" || pathname.startsWith("/settings/");
  const orderedIds = orderFeatures(activeFeatureOrder);
  const orderedFeatures = orderedIds
    .map((id) => FEATURES.find((feature) => feature.id === id))
    .filter((feature): feature is FeatureDefinition => feature !== undefined)
    .filter((feature) => !activeHiddenFeatures.includes(feature.id));

  return (
    <aside className="sidebar">
      <Link href="/" className="brand" aria-label="LifeOS home" prefetch>
        <span className="brand__mark" aria-hidden="true">
          <span />
          <span />
          <span />
          <span />
        </span>
        <span className="brand__text">
          <span className="brand__name">LifeOS</span>
          <span className="brand__tag">Personal operating system</span>
        </span>
      </Link>

      <nav className="nav" aria-label="Primary">
        <p className="nav__label">Workspace</p>
        {orderedFeatures.map((feature) => {
          const active = isActive(pathname, feature);
          return (
            <Link
              key={feature.id}
              href={feature.href}
              prefetch
              className={`nav__item${active ? " nav__item--active" : ""}`}
              aria-current={active ? "page" : undefined}
              aria-label={feature.name}
            >
              <svg
                className="nav__icon"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                {NAV_ICONS[feature.id]}
              </svg>
              <span className="nav__item-label">{feature.name}</span>
              <NavPendingHint />
            </Link>
          );
        })}
        <Link
          href="/settings"
          prefetch
          className={`nav__item${settingsActive ? " nav__item--active" : ""}`}
          aria-current={settingsActive ? "page" : undefined}
          aria-label="Settings"
        >
          <svg
            className="nav__icon"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <circle cx="12" cy="12" r="3" />
            <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.9.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.9 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.9.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.9-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.9V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" />
          </svg>
          <span className="nav__item-label">Settings</span>
          <NavPendingHint />
        </Link>
      </nav>

      <div className="sidebar__footer">
        <p className="sidebar__branch" title={branch}>
          {branch}
        </p>
        <p className="sidebar__version">{commit}</p>
        {authEnabled ? (
          <button
            type="button"
            className="sidebar__signout"
            onClick={handleSignOut}
            disabled={signingOut}
          >
            {signingOut ? "Signing out..." : "Sign out"}
          </button>
        ) : null}
      </div>
    </aside>
  );
}
