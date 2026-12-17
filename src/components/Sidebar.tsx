"use client";

import Link, { useLinkStatus } from "next/link";
import { usePathname } from "next/navigation";
import type { FeatureId } from "@/lib/domain/settings";

interface SidebarProps {
  hiddenFeatures?: FeatureId[];
  commit?: string;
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

export function Sidebar({ hiddenFeatures = [], commit = "unknown" }: SidebarProps) {
  const pathname = usePathname();
  const homeActive = pathname === "/";
  const peopleActive = pathname === "/people" || pathname.startsWith("/people/");
  const tasksActive = pathname === "/tasks" || pathname.startsWith("/tasks/");
  const calendarActive = pathname === "/calendar" || pathname.startsWith("/calendar/");
  const settingsActive = pathname === "/settings" || pathname.startsWith("/settings/");
  const homeHidden = hiddenFeatures.includes("home");
  const peopleHidden = hiddenFeatures.includes("people");
  const tasksHidden = hiddenFeatures.includes("tasks");
  const calendarHidden = hiddenFeatures.includes("calendar");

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
        {!homeHidden && (
          <Link
            href="/"
            prefetch
            className={`nav__item${homeActive ? " nav__item--active" : ""}`}
            aria-current={homeActive ? "page" : undefined}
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
              <path d="M3.5 10.5 12 4l8.5 6.5" />
              <path d="M5.5 9.5V20h13V9.5" />
              <path d="M10 20v-5h4v5" />
            </svg>
            <span>Home</span>
            <NavPendingHint />
          </Link>
        )}
        {!peopleHidden && (
          <Link
            href="/people"
            prefetch
            className={`nav__item${peopleActive ? " nav__item--active" : ""}`}
            aria-current={peopleActive ? "page" : undefined}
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
              <path d="M16 20v-1.5a3.5 3.5 0 0 0-3.5-3.5h-5A3.5 3.5 0 0 0 4 18.5V20" />
              <circle cx="10" cy="8" r="3.2" />
              <path d="M20 20v-1.4a3.4 3.4 0 0 0-2.6-3.3" />
              <path d="M15.4 5.2a3.2 3.2 0 0 1 0 5.6" />
            </svg>
            <span>People</span>
            <NavPendingHint />
          </Link>
        )}
        {!tasksHidden && (
          <Link
            href="/tasks"
            prefetch
            className={`nav__item${tasksActive ? " nav__item--active" : ""}`}
            aria-current={tasksActive ? "page" : undefined}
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
              <path d="M4 13h4l1.6 2.2h4.8L16 13h4" />
              <path d="M5.6 5h12.8L20 13v5a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-5z" />
            </svg>
            <span>Tasks</span>
            <NavPendingHint />
          </Link>
        )}
        {!calendarHidden && (
          <Link
            href="/calendar"
            prefetch
            className={`nav__item${calendarActive ? " nav__item--active" : ""}`}
            aria-current={calendarActive ? "page" : undefined}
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
              <rect x="3.5" y="5" width="17" height="15" rx="2.5" />
              <path d="M3.5 9.5h17" />
              <path d="M8 3v4" />
              <path d="M16 3v4" />
            </svg>
            <span>Calendar</span>
            <NavPendingHint />
          </Link>
        )}
        <Link
          href="/settings"
          prefetch
          className={`nav__item${settingsActive ? " nav__item--active" : ""}`}
          aria-current={settingsActive ? "page" : undefined}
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
          <span>Settings</span>
          <NavPendingHint />
        </Link>
      </nav>

      <div className="sidebar__footer">
        <p className="sidebar__version">{commit}</p>
      </div>
    </aside>
  );
}
