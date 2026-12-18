import { projectTaskEntries, type Project } from "./project";
import type { EnergyLevel, Task, TaskStatus } from "./task";

/** A calendar month. `month` is zero-based (0 = January, 11 = December). */
export interface CalendarMonth {
  year: number;
  month: number;
}

export interface CalendarDay {
  /** Calendar date in YYYY-MM-DD form. */
  dateKey: string;
  /** Day of the month (1-31). */
  day: number;
  /** False for leading/trailing days borrowed from the previous/next month. */
  inMonth: boolean;
  /** 0 = Sunday ... 6 = Saturday. */
  weekday: number;
}

export interface CalendarWeekDay {
  /** Calendar date in YYYY-MM-DD form. */
  dateKey: string;
  /** Day of the month (1-31). */
  day: number;
  /** 0 = Sunday ... 6 = Saturday. */
  weekday: number;
}

/**
 * One item placed on the calendar. Tasks are the first source; future features
 * can contribute entries without changing the grid or the day panel.
 */
export interface CalendarEntry {
  id: string;
  dateKey: string;
  title: string;
  source: string;
  sourceLabel: string;
  tags?: string[];
  timeMinutes?: number;
  energy?: EnergyLevel;
  status?: TaskStatus;
  href?: string;
  /** True for tasks delegated into a project. */
  delegated?: boolean;
  projectId?: string;
  projectName?: string;
}

export const WEEKDAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;

const MONTH_LABELS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;

function pad2(value: number): string {
  return String(value).padStart(2, "0");
}

/** Builds a YYYY-MM-DD key from a year, zero-based month, and day of month. */
export function toDateKey(year: number, monthIndex: number, day: number): string {
  return `${String(year).padStart(4, "0")}-${pad2(monthIndex + 1)}-${pad2(day)}`;
}

/** Local calendar date key for a Date (used for "today"). */
export function dateKeyFromDate(date: Date): string {
  return toDateKey(date.getFullYear(), date.getMonth(), date.getDate());
}

export function parseDateKey(
  dateKey: string,
): { year: number; month: number; day: number } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey);
  if (!match) {
    return null;
  }
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month ||
    date.getUTCDate() !== day
  ) {
    return null;
  }
  return { year, month, day };
}

/** Number of days in a zero-based month. */
export function daysInMonth(year: number, monthIndex: number): number {
  return new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
}

/** Moves forward or backward by whole months, rolling the year. */
export function shiftMonth(month: CalendarMonth, delta: number): CalendarMonth {
  const total = month.year * 12 + month.month + delta;
  const year = Math.floor(total / 12);
  const normalizedMonth = ((total % 12) + 12) % 12;
  return { year, month: normalizedMonth };
}

export function monthOfDate(date: Date): CalendarMonth {
  return { year: date.getFullYear(), month: date.getMonth() };
}

export function isSameMonth(a: CalendarMonth, b: CalendarMonth): boolean {
  return a.year === b.year && a.month === b.month;
}

/** "December 2026" */
export function monthLabel(month: CalendarMonth): string {
  const label = MONTH_LABELS[month.month] ?? "";
  return `${label} ${month.year}`;
}

/** "Thursday, 17 December 2026" */
export function dayLabel(dateKey: string): string {
  const parsed = parseDateKey(dateKey);
  if (!parsed) {
    return dateKey;
  }
  return new Intl.DateTimeFormat("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(parsed.year, parsed.month, parsed.day)));
}

/**
 * Fixed 6-week grid (42 days), Sunday-first, covering the whole month plus
 * leading/trailing days so every month renders the same height.
 */
export function buildMonthGrid(month: CalendarMonth): CalendarDay[][] {
  const firstWeekday = new Date(Date.UTC(month.year, month.month, 1)).getUTCDay();
  const weeks: CalendarDay[][] = [];
  for (let weekIndex = 0; weekIndex < 6; weekIndex += 1) {
    const week: CalendarDay[] = [];
    for (let weekday = 0; weekday < 7; weekday += 1) {
      const dayOffset = weekIndex * 7 + weekday - firstWeekday;
      const date = new Date(Date.UTC(month.year, month.month, 1 + dayOffset));
      week.push({
        dateKey: toDateKey(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()),
        day: date.getUTCDate(),
        inMonth: date.getUTCFullYear() === month.year && date.getUTCMonth() === month.month,
        weekday,
      });
    }
    weeks.push(week);
  }
  return weeks;
}

/** Builds the Sunday-first week containing a local Date. */
export function weekDaysForDate(date: Date): CalendarWeekDay[] {
  const start = new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate() - date.getDay(),
  );
  const days: CalendarWeekDay[] = [];
  for (let weekday = 0; weekday < 7; weekday += 1) {
    const current = new Date(
      start.getFullYear(),
      start.getMonth(),
      start.getDate() + weekday,
    );
    days.push({
      dateKey: dateKeyFromDate(current),
      day: current.getDate(),
      weekday,
    });
  }
  return days;
}

/** "13\u201319 December 2026" or a fully qualified cross-month range. */
export function weekRangeLabel(days: readonly CalendarWeekDay[]): string {
  if (days.length === 0) {
    return "";
  }
  const first = parseDateKey(days[0].dateKey);
  const last = parseDateKey(days[days.length - 1].dateKey);
  if (!first || !last) {
    return "";
  }
  const format = (year: number, month: number, day: number) =>
    new Intl.DateTimeFormat("en-GB", {
      day: "numeric",
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    }).format(new Date(Date.UTC(year, month, day)));
  const endLabel = format(last.year, last.month, last.day);
  if (first.year === last.year && first.month === last.month) {
    return `${first.day}\u2013${endLabel}`;
  }
  return `${format(first.year, first.month, first.day)} \u2013 ${endLabel}`;
}

/** Maps tasks onto their due dates so the calendar can show them. */
export function taskEntries(tasks: readonly Task[]): CalendarEntry[] {
  return tasks.map((task) => ({
    id: `task:${task.id}`,
    dateKey: task.dueDate,
    title: task.title,
    source: "tasks",
    sourceLabel: "Task",
    tags: [...task.tags],
    timeMinutes: task.timeMinutes,
    energy: task.energy,
    status: task.status,
    href: "/tasks",
  }));
}

/**
 * Maps delegated project tasks onto their due dates, marked as delegated and
 * linked back to their project page.
 */
export function projectTaskCalendarEntries(projects: readonly Project[]): CalendarEntry[] {
  return projectTaskEntries(projects).map(({ projectId, projectName, task }) => ({
    id: `project-task:${projectId}:${task.id}`,
    dateKey: task.dueDate,
    title: task.title,
    source: "project",
    sourceLabel: "Delegated",
    delegated: true,
    projectId,
    projectName,
    tags: [...task.tags],
    timeMinutes: task.timeMinutes,
    energy: task.energy,
    status: task.status,
    href: `/projects/${projectId}`,
  }));
}

/** Groups entries by date key, sorting each day's entries by title. */
export function groupEntriesByDate(
  entries: readonly CalendarEntry[],
): Map<string, CalendarEntry[]> {
  const grouped = new Map<string, CalendarEntry[]>();
  for (const entry of entries) {
    const list = grouped.get(entry.dateKey);
    if (list) {
      list.push(entry);
    } else {
      grouped.set(entry.dateKey, [entry]);
    }
  }
  for (const list of grouped.values()) {
    list.sort((a, b) => a.title.localeCompare(b.title, undefined, { sensitivity: "base" }));
  }
  return grouped;
}

/** Counts entries whose date falls inside the given month. */
export function countEntriesInMonth(
  entries: readonly CalendarEntry[],
  month: CalendarMonth,
): number {
  let count = 0;
  for (const entry of entries) {
    const parsed = parseDateKey(entry.dateKey);
    if (parsed && parsed.year === month.year && parsed.month === month.month) {
      count += 1;
    }
  }
  return count;
}
