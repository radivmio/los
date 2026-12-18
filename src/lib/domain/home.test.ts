import { describe, expect, it } from "vitest";
import { HOME_TOP_SHORTCUTS_LIMIT, tasksDueOn, topVisitedSites } from "./home";
import type { Site } from "./site";
import type { Task } from "./task";

function makeSite(overrides: Partial<Site> = {}): Site {
  return {
    id: "s1",
    title: "YouTube",
    url: "https://youtube.com/",
    description: "",
    visits: 0,
    lastVisitedAt: null,
    createdAt: "2026-12-17T09:00:00.000Z",
    updatedAt: "2026-12-17T09:00:00.000Z",
    ...overrides,
  };
}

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

describe("topVisitedSites", () => {
  it("sorts by visits and caps at the homepage limit", () => {
    const sites = Array.from({ length: 7 }, (_, index) =>
      makeSite({
        id: `s${index}`,
        title: `Site ${index}`,
        visits: (index * 3) % 7,
      }),
    );
    expect(HOME_TOP_SHORTCUTS_LIMIT).toBe(5);

    const top = topVisitedSites(sites);
    expect(top).toHaveLength(5);
    expect(top.map((site) => site.id)).toEqual(["s2", "s4", "s6", "s1", "s3"]);
  });

  it("uses recency and title as tie-breakers", () => {
    const sites = [
      makeSite({ id: "a", title: "Zeta", visits: 4 }),
      makeSite({
        id: "b",
        title: "Alpha",
        visits: 4,
        lastVisitedAt: "2026-12-18T09:00:00.000Z",
      }),
      makeSite({
        id: "c",
        title: "Beta",
        visits: 4,
        lastVisitedAt: "2026-12-18T10:00:00.000Z",
      }),
    ];
    expect(topVisitedSites(sites, 3).map((site) => site.id)).toEqual(["c", "b", "a"]);
  });

  it("supports custom limits and ignores non-positive ones", () => {
    const sites = [makeSite({ id: "a", visits: 3 }), makeSite({ id: "b", visits: 1 })];
    expect(topVisitedSites(sites, 1).map((site) => site.id)).toEqual(["a"]);
    expect(topVisitedSites(sites, 0)).toEqual([]);
    expect(topVisitedSites(sites, -2)).toEqual([]);
    expect(topVisitedSites(sites, 2.5)).toEqual([]);
  });

  it("does not mutate the input array", () => {
    const sites = [makeSite({ id: "a", visits: 1 }), makeSite({ id: "b", visits: 9 })];
    topVisitedSites(sites);
    expect(sites.map((site) => site.id)).toEqual(["a", "b"]);
  });
});

describe("tasksDueOn", () => {
  it("keeps only tasks due on the date", () => {
    const tasks = [
      makeTask({ id: "t1", dueDate: "2026-12-18" }),
      makeTask({ id: "t2", dueDate: "2026-12-19" }),
      makeTask({ id: "t3", dueDate: "2026-12-17" }),
    ];
    expect(tasksDueOn(tasks, "2026-12-18").map((task) => task.id)).toEqual(["t1"]);
  });

  it("puts open tasks before done tasks, then follows due-date order", () => {
    const tasks = [
      makeTask({
        id: "t1",
        title: "Done early",
        status: "done",
        completedAt: "2026-12-18T08:00:00.000Z",
        createdAt: "2026-12-16T09:00:00.000Z",
      }),
      makeTask({ id: "t2", title: "Open later", createdAt: "2026-12-17T10:00:00.000Z" }),
      makeTask({
        id: "t3",
        title: "Done late",
        status: "done",
        completedAt: "2026-12-18T09:00:00.000Z",
        createdAt: "2026-12-15T09:00:00.000Z",
      }),
      makeTask({ id: "t4", title: "Open earlier", createdAt: "2026-12-17T08:00:00.000Z" }),
    ];
    expect(tasksDueOn(tasks, "2026-12-18").map((task) => task.id)).toEqual([
      "t4",
      "t2",
      "t3",
      "t1",
    ]);
  });
});
