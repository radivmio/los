"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export function Sidebar() {
  const pathname = usePathname();
  const peopleActive = pathname === "/" || pathname.startsWith("/people");
  const tasksActive = pathname === "/tasks" || pathname.startsWith("/tasks/");

  return (
    <aside className="sidebar">
      <Link href="/" className="brand" aria-label="LifeOS home">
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
        <Link
          href="/"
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
        </Link>
        <Link
          href="/tasks"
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
        </Link>
      </nav>

      <div className="sidebar__footer">
        <p className="sidebar__note">
          Scoring follows the Teammate Reliability &amp; Role-Fit rubric.
        </p>
        <p className="sidebar__version">LifeOS · v0.1</p>
      </div>
    </aside>
  );
}
