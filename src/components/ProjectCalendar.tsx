"use client";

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
  shiftMonth,
  type CalendarEntry,
  type CalendarMonth,
} from "@/lib/domain/calendar";
import type { Person } from "@/lib/domain/person";
import { projectTaskAssignments, type Project } from "@/lib/domain/project";
import { ENERGY_LABELS } from "@/lib/domain/task";
import { formatDuration } from "@/lib/format";

interface ProjectCalendarProps {
  project: Project;
  people: Person[];
  todayKey: string;
  initialMonth: CalendarMonth;
}

function projectEntries(project: Project): CalendarEntry[] {
  return project.tasks.map((task) => ({
    id: `project-task:${task.id}`,
    dateKey: task.dueDate,
    title: task.title,
    source: "project",
    sourceLabel: "Project task",
    tags: [...task.tags],
    timeMinutes: task.timeMinutes,
    energy: task.energy,
    status: task.status,
  }));
}

export function ProjectCalendar({
  project,
  people,
  todayKey,
  initialMonth,
}: ProjectCalendarProps) {
  const [viewMonth, setViewMonth] = useState<CalendarMonth>(() => ({ ...initialMonth }));
  const [selectedDate, setSelectedDate] = useState<string>(todayKey);

  const entries = useMemo(() => projectEntries(project), [project]);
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

  const personById = useMemo(
    () => new Map(people.map((person) => [person.id, person])),
    [people],
  );
  const roleById = useMemo(
    () => new Map(project.roles.map((role) => [role.id, role])),
    [project.roles],
  );
  const taskByEntryId = useMemo(
    () => new Map(project.tasks.map((task) => [`project-task:${task.id}`, task])),
    [project.tasks],
  );

  function goToToday() {
    setViewMonth(todayMonth);
    setSelectedDate(todayKey);
  }

  function entryCountLabel(count: number): string {
    return count === 1 ? "1 entry" : `${count} entries`;
  }

  return (
    <div className="project-calendar">
      <div className="calendar-layout">
        <section className="card calendar-panel" aria-labelledby="project-calendar-heading">
          <div className="calendar-toolbar">
            <h2 id="project-calendar-heading" className="sr-only">
              {project.name} calendar — {monthLabel(viewMonth)}
            </h2>
            <div className="calendar-nav">
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setViewMonth(shiftMonth(viewMonth, -1))}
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
                onClick={() => setViewMonth(shiftMonth(viewMonth, 1))}
                aria-label={`Next month, ${monthLabel(shiftMonth(viewMonth, 1))}`}
              >
                Next →
              </button>
            </div>
            <p className="calendar-toolbar__label" aria-live="polite">
              {monthLabel(viewMonth)} · {monthEntryCount}{" "}
              {monthEntryCount === 1 ? "entry" : "entries"}
            </p>
          </div>

          <div className="calendar-weekdays" aria-hidden="true">
            {WEEKDAY_LABELS.map((label) => (
              <span key={label} className="calendar-weekday">
                {label}
              </span>
            ))}
          </div>

          <div
            className="calendar-grid"
            role="grid"
            aria-label={`${project.name} — ${monthLabel(viewMonth)}`}
          >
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
                              }`}
                            >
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

        <aside className="card calendar-agenda" aria-labelledby="project-agenda-heading">
          <p className="eyebrow">Selected day</p>
          <h2 id="project-agenda-heading">{dayLabel(selectedDate)}</h2>
          <p className="calendar-agenda__count">
            {selectedEntries.length === 0
              ? "Nothing scheduled."
              : entryCountLabel(selectedEntries.length)}
          </p>

          {selectedEntries.length === 0 && (
            <p className="calendar-agenda__empty">
              No tasks due on this day. Pick another day or add a task from the Tasks
              tab.
            </p>
          )}

          {selectedEntries.length > 0 && (
            <ul className="calendar-agenda__list" aria-label={`Entries for ${selectedDate}`}>
              {selectedEntries.map((entry) => {
                const task = taskByEntryId.get(entry.id);
                const done = entry.status === "done";
                const energyTone = entry.energy ?? "none";
                const roleTitles: string[] = [];
                const assigneeNames: string[] = [];
                if (task) {
                  for (const assignment of projectTaskAssignments(task)) {
                    const role = assignment.roleId
                      ? roleById.get(assignment.roleId)
                      : undefined;
                    if (role && !roleTitles.includes(role.title)) {
                      roleTitles.push(role.title);
                    }
                    const person = assignment.personId
                      ? personById.get(assignment.personId)
                      : undefined;
                    if (person && !assigneeNames.includes(person.name)) {
                      assigneeNames.push(person.name);
                    }
                  }
                }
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
                        <span
                          className={`status-chip ${
                            done ? "status-chip--visible" : "status-chip--open"
                          }`}
                        >
                          {done ? "Done" : "Open"}
                        </span>
                        <span className="role-chip">{entry.sourceLabel}</span>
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
                              <span className={`energy-badge energy-badge--${entry.energy}`}>
                                {ENERGY_LABELS[entry.energy]}
                              </span>
                            </dd>
                          </div>
                        )}
                        {roleTitles.length > 0 && (
                          <div className="calendar-agenda__meta-item">
                            <dt>Role</dt>
                            <dd>{roleTitles.join(", ")}</dd>
                          </div>
                        )}
                        {assigneeNames.length > 0 && (
                          <div className="calendar-agenda__meta-item">
                            <dt>Assigned</dt>
                            <dd>{assigneeNames.join(", ")}</dd>
                          </div>
                        )}
                      </dl>
                    </div>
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
