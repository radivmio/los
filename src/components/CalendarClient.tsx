"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  WEEKDAY_LABELS,
  buildMonthGrid,
  countEntriesInMonth,
  dayLabel,
  groupEntriesByDate,
  isSameMonth,
  monthLabel,
  parseDateKey,
  projectTaskCalendarEntries,
  shiftMonth,
  taskEntries,
  type CalendarEntry,
  type CalendarMonth,
} from "@/lib/domain/calendar";
import type { Project } from "@/lib/domain/project";
import { ENERGY_LABELS } from "@/lib/domain/task";
import type { Task } from "@/lib/domain/task";
import { formatDuration } from "@/lib/format";

const NO_PROJECTS: Project[] = [];

interface CalendarClientProps {
  initialTasks: Task[];
  projects?: Project[];
  todayKey: string;
  initialMonth: CalendarMonth;
}

interface EntrySource {
  entries: CalendarEntry[];
}

/** Inbox tasks and delegated project tasks share one calendar. */
function collectEntries(tasks: readonly Task[], projects: readonly Project[]): EntrySource {
  return {
    entries: [...taskEntries(tasks), ...projectTaskCalendarEntries(projects)],
  };
}

export function CalendarClient({
  initialTasks,
  projects = NO_PROJECTS,
  todayKey,
  initialMonth,
}: CalendarClientProps) {
  const [viewMonth, setViewMonth] = useState<CalendarMonth>(() => ({ ...initialMonth }));
  const [selectedDate, setSelectedDate] = useState<string>(todayKey);

  const entries = useMemo(
    () => collectEntries(initialTasks, projects).entries,
    [initialTasks, projects],
  );
  const entriesByDate = useMemo(() => groupEntriesByDate(entries), [entries]);
  const weeks = useMemo(() => buildMonthGrid(viewMonth), [viewMonth]);
  const monthEntryCount = useMemo(
    () => countEntriesInMonth(entries, viewMonth),
    [entries, viewMonth],
  );
  const selectedEntries = entriesByDate.get(selectedDate) ?? [];
  const todayParsed = parseDateKey(todayKey);
  const todayMonth: CalendarMonth = todayParsed
    ? { year: todayParsed.year, month: todayParsed.month }
    : initialMonth;
  const viewingCurrentMonth = isSameMonth(viewMonth, todayMonth);

  function goToMonth(month: CalendarMonth) {
    setViewMonth(month);
  }

  function goToToday() {
    setViewMonth(todayMonth);
    setSelectedDate(todayKey);
  }

  function entryCountLabel(count: number): string {
    return count === 1 ? "1 entry" : `${count} entries`;
  }

  return (
    <div className="page">
      <header className="page-header">
        <div className="page-header__text">
          <p className="eyebrow">Calendar</p>
          <h1>{monthLabel(viewMonth)}</h1>
          <p className="page-subtitle">
            Tasks and delegated project tasks placed on their due dates, with room for
            other features to show up here later.
          </p>
        </div>
        <div className="stat-strip" aria-label="Calendar summary">
          <div className="stat">
            <span className="stat__value">{monthEntryCount}</span>
            <span className="stat__label">{monthEntryCount === 1 ? "entry" : "entries"}</span>
          </div>
          <div className="stat">
            <span className="stat__value">{entries.length}</span>
            <span className="stat__label">total tasks</span>
          </div>
        </div>
      </header>

      <div className="calendar-layout">
        <section className="card calendar-panel" aria-labelledby="calendar-heading">
          <div className="calendar-toolbar">
            <h2 id="calendar-heading" className="sr-only">
              {monthLabel(viewMonth)} calendar
            </h2>
            <div className="calendar-nav">
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => goToMonth(shiftMonth(viewMonth, -1))}
                aria-label={`Previous month, ${monthLabel(shiftMonth(viewMonth, -1))}`}
              >
                ← Prev
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={goToToday}
                disabled={viewingCurrentMonth && selectedDate === todayKey}
              >
                Today
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => goToMonth(shiftMonth(viewMonth, 1))}
                aria-label={`Next month, ${monthLabel(shiftMonth(viewMonth, 1))}`}
              >
                Next →
              </button>
            </div>
            <p className="calendar-toolbar__label" aria-live="polite">
              {monthLabel(viewMonth)}
            </p>
          </div>

          <div className="calendar-weekdays" aria-hidden="true">
            {WEEKDAY_LABELS.map((label) => (
              <span key={label} className="calendar-weekday">
                {label}
              </span>
            ))}
          </div>

          <div className="calendar-grid" role="grid" aria-label={monthLabel(viewMonth)}>
            {weeks.map((week, weekIndex) => (
              <div className="calendar-week" role="row" key={weekIndex}>
                {week.map((day) => {
                  const dayEntries = entriesByDate.get(day.dateKey) ?? [];
                  const isToday = day.dateKey === todayKey;
                  const isSelected = day.dateKey === selectedDate;
                  const classNames = [
                    "calendar-day",
                    day.inMonth ? "" : "calendar-day--outside",
                    isToday ? "calendar-day--today" : "",
                    isSelected ? "calendar-day--selected" : "",
                  ]
                    .filter(Boolean)
                    .join(" ");
                  return (
                    <button
                      key={day.dateKey}
                      type="button"
                      role="gridcell"
                      className={classNames}
                      onClick={() => setSelectedDate(day.dateKey)}
                      aria-selected={isSelected}
                      aria-label={`${dayLabel(day.dateKey)}, ${entryCountLabel(dayEntries.length)}`}
                    >
                      <span className="calendar-day__number">{day.day}</span>
                      {dayEntries.length > 0 && (
                        <span className="calendar-day__entries">
                          {dayEntries.slice(0, 3).map((entry) => (
                            <span
                              key={entry.id}
                              className={`calendar-entry calendar-entry--${entry.energy ?? "none"}${
                                entry.status === "done" ? " calendar-entry--done" : ""
                              }${entry.delegated ? " calendar-entry--delegated" : ""}`}
                              title={
                                entry.delegated && entry.projectName
                                  ? `Delegated · ${entry.projectName} · ${
                                      entry.status === "done" ? "Done" : "Open"
                                    }`
                                  : undefined
                              }
                            >
                              {entry.delegated && (
                                <span className="calendar-entry__badge">Delegated</span>
                              )}
                              {entry.title}
                            </span>
                          ))}
                          {dayEntries.length > 3 && (
                            <span className="calendar-day__more">
                              +{dayEntries.length - 3} more
                            </span>
                          )}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
        </section>

        <aside className="card calendar-agenda" aria-labelledby="calendar-agenda-heading">
          <p className="eyebrow">Selected day</p>
          <h2 id="calendar-agenda-heading">{dayLabel(selectedDate)}</h2>
          <p className="calendar-agenda__count">
            {selectedEntries.length === 0
              ? "Nothing scheduled."
              : entryCountLabel(selectedEntries.length)}
          </p>

          {selectedEntries.length === 0 && (
            <p className="calendar-agenda__empty">
              No tasks due on this day. Pick another day or add one from the Tasks inbox.
            </p>
          )}

          {selectedEntries.length > 0 && (
            <ul className="calendar-agenda__list" aria-label={`Entries for ${selectedDate}`}>
              {selectedEntries.map((entry) => {
                const done = entry.status === "done";
                const energyTone = entry.energy ?? "none";
                const hasMeta = entry.timeMinutes !== undefined || entry.energy !== undefined;
                return (
                  <li
                    key={entry.id}
                    className={`calendar-agenda__item calendar-agenda__item--${energyTone}${
                      done ? " calendar-agenda__item--done" : ""
                    }`}
                  >
                    <div className="calendar-agenda__head">
                      <h3
                        className={`calendar-agenda__title${
                          done ? " calendar-agenda__title--done" : ""
                        }`}
                      >
                        {entry.title}
                      </h3>
                      <span className="calendar-agenda__chips">
                        {entry.delegated ? (
                          <>
                            <span
                              className={`status-chip ${
                                done ? "status-chip--visible" : "status-chip--open"
                              }`}
                            >
                              {done ? "Done" : "Open"}
                            </span>
                            <span className="role-chip role-chip--delegated">
                              {entry.projectName
                                ? `Delegated · ${entry.projectName}`
                                : "Delegated"}
                            </span>
                          </>
                        ) : (
                          <>
                            {done && (
                              <span className="status-chip status-chip--visible">Done</span>
                            )}
                            <span className="role-chip">{entry.sourceLabel}</span>
                          </>
                        )}
                      </span>
                    </div>
                    {entry.tags && entry.tags.length > 0 && (
                      <div className="calendar-agenda__section calendar-agenda__section--tags">
                        <div className="tag-list" aria-label={`Tags for ${entry.title}`}>
                          {entry.tags.map((tag) => (
                            <span key={tag} className="tag-chip">
                              #{tag}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                    {hasMeta && (
                      <div className="calendar-agenda__section calendar-agenda__section--meta">
                        <dl className="calendar-agenda__meta">
                          {entry.timeMinutes !== undefined && (
                            <div className="calendar-agenda__meta-item">
                              <dt>Time</dt>
                              <dd>{formatDuration(entry.timeMinutes)}</dd>
                            </div>
                          )}
                          {entry.energy && (
                            <div className="calendar-agenda__meta-item">
                              <dt>Energy</dt>
                              <dd>
                                <span
                                  className={`energy-badge energy-badge--${entry.energy}`}
                                >
                                  {ENERGY_LABELS[entry.energy]}
                                </span>
                              </dd>
                            </div>
                          )}
                        </dl>
                      </div>
                    )}
                    {entry.href && (
                      <div className="calendar-agenda__section calendar-agenda__section--action">
                        <Link href={entry.href} className="calendar-agenda__link">
                          {entry.source === "project" ? "Open project" : "Open in Tasks"}
                          <span aria-hidden="true">→</span>
                        </Link>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </aside>
      </div>
    </div>
  );
}
