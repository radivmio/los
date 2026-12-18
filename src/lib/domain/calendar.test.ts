import { describe, expect, it } from "vitest";
import {
  buildMonthGrid,
  countEntriesInMonth,
  dateKeyFromDate,
  dayLabel,
  daysInMonth,
  groupEntriesByDate,
  isSameMonth,
  monthLabel,
  monthOfDate,
  parseDateKey,
  projectTaskCalendarEntries,
  shiftMonth,
  taskEntries,
  toDateKey,
  weekDaysForDate,
  weekRangeLabel,
  type CalendarEntry,
} from "./calendar";
import type { Project, ProjectTask } from "./project";
import type { Task } from "./task";

function makeTask(overrides: Partial<Task> = {}): Task {
  return {
    id: "t1",
    title: "Call the bank",
    tags: ["admin"],
    timeMinutes: 30,
    energy: "medium",
    dueDate: "2026-12-18",
    status: "open",
    completedAt: null,
    createdAt: "2026-12-17T09:00:00.000Z",
    updatedAt: "2026-12-17T09:00:00.000Z",
    ...overrides,
  };
}

function makeProjectTask(overrides: Partial<ProjectTask> = {}): ProjectTask {
  return {
    id: "pt1",
    title: "Draft the brief",
    tags: ["writing"],
    timeMinutes: 45,
    energy: "high",
    dueDate: "2026-12-18",
    status: "open",
    completedAt: null,
    roleId: "r1",
    assigneeId: "p1",
    createdAt: "2026-12-17T09:00:00.000Z",
    updatedAt: "2026-12-17T09:00:00.000Z",
    ...overrides,
  };
}

function makeProject(overrides: Partial<Project> = {}): Project {
  return {
    id: "proj1",
    name: "Kitchen remodel",
    description: "",
    status: "active",
    startDate: "2026-12-01",
    dueDate: "2027-01-15",
    roles: [],
    tasks: [makeProjectTask()],
    createdAt: "2026-12-01T09:00:00.000Z",
    updatedAt: "2026-12-01T09:00:00.000Z",
    ...overrides,
  };
}

describe("calendar dates", () => {
  it("builds and parses date keys", () => {
    expect(toDateKey(2026, 11, 18)).toBe("2026-12-18");
    expect(toDateKey(2026, 0, 5)).toBe("2026-01-05");
    expect(parseDateKey("2026-12-18")).toEqual({ year: 2026, month: 11, day: 18 });
    expect(parseDateKey("2026-02-30")).toBeNull();
    expect(parseDateKey("18-12-2026")).toBeNull();
    expect(parseDateKey("2026-13-01")).toBeNull();
  });

  it("derives the local date key from a Date", () => {
    expect(dateKeyFromDate(new Date(2026, 11, 17, 23, 30))).toBe("2026-12-17");
  });

  it("counts days per month including leap years", () => {
    expect(daysInMonth(2026, 11)).toBe(31);
    expect(daysInMonth(2026, 1)).toBe(28);
    expect(daysInMonth(2024, 1)).toBe(29);
  });

  it("shifts months across year boundaries", () => {
    expect(shiftMonth({ year: 2026, month: 11 }, 1)).toEqual({ year: 2027, month: 0 });
    expect(shiftMonth({ year: 2026, month: 0 }, -1)).toEqual({ year: 2025, month: 11 });
    expect(shiftMonth({ year: 2026, month: 5 }, -18)).toEqual({ year: 2024, month: 11 });
    expect(shiftMonth({ year: 2026, month: 5 }, 25)).toEqual({ year: 2028, month: 6 });
  });

  it("formats month and day labels", () => {
    expect(monthLabel({ year: 2026, month: 11 })).toBe("December 2026");
    expect(monthLabel({ year: 2027, month: 0 })).toBe("January 2027");
    expect(dayLabel("2026-12-18")).toBe("Friday, 18 December 2026");
    expect(dayLabel("not-a-date")).toBe("not-a-date");
  });

  it("compares and derives months", () => {
    expect(monthOfDate(new Date(2026, 11, 17))).toEqual({ year: 2026, month: 11 });
    expect(isSameMonth({ year: 2026, month: 11 }, { year: 2026, month: 11 })).toBe(true);
    expect(isSameMonth({ year: 2026, month: 11 }, { year: 2027, month: 11 })).toBe(false);
  });

  it("builds the Sunday-first week containing a date", () => {
    const days = weekDaysForDate(new Date(2026, 11, 18));
    expect(days).toHaveLength(7);
    expect(days.map((day) => day.dateKey)).toEqual([
      "2026-12-13",
      "2026-12-14",
      "2026-12-15",
      "2026-12-16",
      "2026-12-17",
      "2026-12-18",
      "2026-12-19",
    ]);
    expect(days.map((day) => day.weekday)).toEqual([0, 1, 2, 3, 4, 5, 6]);
    expect(days.map((day) => day.day)).toEqual([13, 14, 15, 16, 17, 18, 19]);
  });

  it("rolls a week across month and year boundaries", () => {
    const days = weekDaysForDate(new Date(2026, 11, 31));
    expect(days[0].dateKey).toBe("2026-12-27");
    expect(days[6].dateKey).toBe("2027-01-02");
    expect(days[3].day).toBe(30);
    expect(days[4].day).toBe(31);
    expect(days[5].day).toBe(1);
    expect(days[6].day).toBe(2);
  });

  it("labels a week range for same-month and cross-month weeks", () => {
    expect(
      weekRangeLabel(weekDaysForDate(new Date(2026, 11, 18))),
    ).toBe("13–19 December 2026");
    expect(
      weekRangeLabel(weekDaysForDate(new Date(2026, 11, 31))),
    ).toBe("27 December 2026 – 2 January 2027");
    expect(weekRangeLabel([])).toBe("");
  });
});

describe("buildMonthGrid", () => {
  it("returns six Sunday-first weeks covering the whole month", () => {
    const weeks = buildMonthGrid({ year: 2026, month: 11 });

    expect(weeks).toHaveLength(6);
    for (const week of weeks) {
      expect(week).toHaveLength(7);
      week.forEach((day, index) => {
        expect(day.weekday).toBe(index);
      });
    }

    expect(weeks[0][0]).toEqual({
      dateKey: "2026-11-29",
      day: 29,
      inMonth: false,
      weekday: 0,
    });
    expect(weeks[0][2]).toEqual({
      dateKey: "2026-12-01",
      day: 1,
      inMonth: true,
      weekday: 2,
    });
    expect(weeks[5][4].dateKey).toBe("2027-01-07");

    const inMonth = weeks.flat().filter((day) => day.inMonth);
    expect(inMonth).toHaveLength(31);
    expect(inMonth[0].dateKey).toBe("2026-12-01");
    expect(inMonth[30].dateKey).toBe("2026-12-31");
  });

  it("handles months that start on Sunday and leap Februaries", () => {
    const february = buildMonthGrid({ year: 2026, month: 1 });
    expect(february[0][0].dateKey).toBe("2026-02-01");
    expect(february.flat().filter((day) => day.inMonth)).toHaveLength(28);

    const leapFebruary = buildMonthGrid({ year: 2024, month: 1 });
    expect(leapFebruary.flat().filter((day) => day.inMonth)).toHaveLength(29);
  });
});

describe("calendar entries", () => {
  it("maps tasks onto their due dates", () => {
    const entries = taskEntries([makeTask(), makeTask({ id: "t2", title: "Pay rent", energy: "high" })]);

    expect(entries).toEqual([
      {
        id: "task:t1",
        dateKey: "2026-12-18",
        title: "Call the bank",
        source: "tasks",
        sourceLabel: "Task",
        tags: ["admin"],
        timeMinutes: 30,
        energy: "medium",
        status: "open",
        href: "/tasks",
      },
      expect.objectContaining({ id: "task:t2", title: "Pay rent", energy: "high" }),
    ]);
  });

  it("maps delegated project tasks onto their due dates with a project marker", () => {
    const entries = projectTaskCalendarEntries([
      makeProject({
        id: "proj1",
        name: "Kitchen remodel",
        tasks: [
          makeProjectTask({ id: "pt1", title: "Draft the brief" }),
          makeProjectTask({
            id: "pt2",
            title: "Order tiles",
            tags: ["shopping"],
            timeMinutes: 20,
            energy: "low",
            dueDate: "2026-12-20",
            status: "done",
            completedAt: "2026-12-20T10:00:00.000Z",
          }),
        ],
      }),
      makeProject({
        id: "proj2",
        name: "Tax prep",
        tasks: [makeProjectTask({ id: "pt3", title: "Collect receipts" })],
      }),
    ]);

    expect(entries).toHaveLength(3);
    expect(entries[0]).toEqual({
      id: "project-task:proj1:pt1",
      dateKey: "2026-12-18",
      title: "Draft the brief",
      source: "project",
      sourceLabel: "Delegated",
      delegated: true,
      projectId: "proj1",
      projectName: "Kitchen remodel",
      tags: ["writing"],
      timeMinutes: 45,
      energy: "high",
      status: "open",
      href: "/projects/proj1",
    });
    expect(entries[1]).toMatchObject({
      id: "project-task:proj1:pt2",
      dateKey: "2026-12-20",
      tags: ["shopping"],
      timeMinutes: 20,
      energy: "low",
      status: "done",
    });
    expect(entries[2]).toMatchObject({
      id: "project-task:proj2:pt3",
      projectId: "proj2",
      projectName: "Tax prep",
      href: "/projects/proj2",
    });
    expect(projectTaskCalendarEntries([])).toEqual([]);
  });

  it("groups entries by date and sorts each day by title", () => {
    const entries: CalendarEntry[] = [
      { id: "a", dateKey: "2026-12-18", title: "Zeta", source: "tasks", sourceLabel: "Task" },
      { id: "b", dateKey: "2026-12-18", title: "alpha", source: "tasks", sourceLabel: "Task" },
      { id: "c", dateKey: "2026-12-19", title: "Solo", source: "tasks", sourceLabel: "Task" },
    ];

    const grouped = groupEntriesByDate(entries);
    expect(grouped.get("2026-12-18")?.map((entry) => entry.title)).toEqual(["alpha", "Zeta"]);
    expect(grouped.get("2026-12-19")?.map((entry) => entry.title)).toEqual(["Solo"]);
    expect(grouped.get("2026-12-20")).toBeUndefined();
  });

  it("counts entries inside a month only", () => {
    const entries = taskEntries([
      makeTask({ id: "t1", dueDate: "2026-12-18" }),
      makeTask({ id: "t2", dueDate: "2026-12-31" }),
      makeTask({ id: "t3", dueDate: "2027-01-05" }),
    ]);

    expect(countEntriesInMonth(entries, { year: 2026, month: 11 })).toBe(2);
    expect(countEntriesInMonth(entries, { year: 2027, month: 0 })).toBe(1);
    expect(countEntriesInMonth(entries, { year: 2026, month: 0 })).toBe(0);
  });
});
