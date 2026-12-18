// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { weekDaysForDate } from "@/lib/domain/calendar";
import type { Project } from "@/lib/domain/project";
import type { Site } from "@/lib/domain/site";
import type { Task } from "@/lib/domain/task";
import { HomeDashboard } from "./HomeDashboard";

vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    ...rest
  }: {
    href: string;
    children: React.ReactNode;
  } & React.AnchorHTMLAttributes<HTMLAnchorElement>) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

const fetchMock = vi.fn();

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

const TODAY = "2026-12-18";

function makeSite(overrides: Partial<Site> = {}): Site {
  return {
    id: "s1",
    title: "YouTube",
    url: "https://www.youtube.com/",
    description: "Channels",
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
    dueDate: TODAY,
    status: "open",
    completedAt: null,
    createdAt: "2026-12-17T09:00:00.000Z",
    updatedAt: "2026-12-17T09:00:00.000Z",
    ...overrides,
  };
}

function makeProject(overrides: Partial<Project> = {}): Project {
  return {
    id: "p1",
    name: "Website relaunch",
    description: "New marketing site",
    status: "active",
    startDate: "2026-12-01",
    dueDate: "2026-12-31",
    roles: [],
    tasks: [],
    createdAt: "2026-12-17T09:00:00.000Z",
    updatedAt: "2026-12-17T09:00:00.000Z",
    ...overrides,
  };
}

function renderDashboard(
  sites: Site[] = [],
  tasks: Task[] = [],
  projects: Project[] = [],
) {
  return render(
    <HomeDashboard
      sites={sites}
      tasks={tasks}
      projects={projects}
      todayKey={TODAY}
      weekDays={weekDaysForDate(new Date(2026, 11, 18))}
    />,
  );
}

describe("HomeDashboard", () => {
  it("shows top shortcuts sorted by visits, capped at five", () => {
    const sites = [
      makeSite({ id: "s1", title: "One", visits: 1 }),
      makeSite({ id: "s2", title: "Two", visits: 6 }),
      makeSite({ id: "s3", title: "Three", visits: 3 }),
      makeSite({ id: "s4", title: "Four", visits: 8 }),
      makeSite({ id: "s5", title: "Five", visits: 2 }),
      makeSite({ id: "s6", title: "Six", visits: 5 }),
      makeSite({ id: "s7", title: "Seven", visits: 0 }),
    ];
    renderDashboard(sites);

    expect(screen.getByRole("heading", { name: "Top shortcuts" })).toBeInTheDocument();
    const list = screen.getByRole("list", { name: "Top used shortcuts" });
    const items = within(list).getAllByRole("listitem");
    expect(items).toHaveLength(5);
    expect(items.map((item) => within(item).getByRole("link").textContent)).toEqual([
      expect.stringContaining("Four"),
      expect.stringContaining("Two"),
      expect.stringContaining("Six"),
      expect.stringContaining("Three"),
      expect.stringContaining("Five"),
    ]);
    expect(items[0]).toHaveTextContent("8 visits");
    expect(items[0]).toHaveTextContent("youtube.com");
    expect(items[0]?.querySelector(".home-shortcut__rank")).toHaveTextContent("1");

    const footer = screen.getByText(/Top 5 of 7 shortcuts/);
    expect(footer).toHaveTextContent("Visits are counted when you open a shortcut.");

    const link = within(items[0]).getByRole("link");
    expect(link).toHaveAttribute("href", "https://www.youtube.com/");
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", "noopener noreferrer");

    expect(screen.getByRole("link", { name: "Manage shortcuts" })).toHaveAttribute(
      "href",
      "/shortcuts",
    );
    expect(screen.getByLabelText("Home summary")).toHaveTextContent(/25\s*visits/i);
  });

  it("records a visit when a top shortcut is opened", async () => {
    fetchMock.mockResolvedValueOnce(Response.json({ site: makeSite({ visits: 4 }) }));
    renderDashboard([makeSite({ id: "s1", title: "YouTube", visits: 3 })]);

    fireEvent.click(screen.getByRole("link", { name: /YouTube/ }));
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/sites/s1/visit");
    expect(init.method).toBe("POST");
    expect(init.keepalive).toBe(true);
  });

  it("lists tasks due today with open tasks first and done styling", () => {
    const tasks = [
      makeTask({
        id: "t1",
        title: "Done task",
        status: "done",
        completedAt: "2026-12-18T08:00:00.000Z",
        createdAt: "2026-12-15T09:00:00.000Z",
        energy: "low",
        timeMinutes: 15,
        tags: ["home"],
      }),
      makeTask({
        id: "t2",
        title: "Review STF 2027 LST",
        tags: ["school"],
        timeMinutes: 90,
        energy: "high",
        createdAt: "2026-12-17T09:00:00.000Z",
      }),
      makeTask({
        id: "t3",
        title: "Next week task",
        dueDate: "2026-12-21",
      }),
    ];
    renderDashboard([], tasks);

    expect(screen.getByRole("heading", { name: "Today's tasks" })).toBeInTheDocument();
    expect(screen.getByText(/1 open\s*·\s*1 done/)).toBeInTheDocument();
    const list = screen.getByRole("list", { name: "Tasks due today" });
    const items = within(list).getAllByRole("listitem");
    expect(items).toHaveLength(2);
    expect(items[0]).toHaveTextContent("Review STF 2027 LST");
    expect(items[0]).toHaveTextContent("#school");
    expect(items[0]).toHaveTextContent("1h 30m");
    expect(items[0]).toHaveTextContent("High");
    expect(items[0]?.className).not.toContain("home-task--done");

    expect(items[1]).toHaveTextContent("Done task");
    expect(items[1]?.className).toContain("home-task--done");
    expect(items[1]).toHaveTextContent("Done");
    expect(items[1]).toHaveTextContent("15m");
    expect(items[1]).toHaveTextContent("Low");
    expect(within(list).queryByText("Next week task")).not.toBeInTheDocument();

    const summary = screen.getByLabelText("Home summary");
    expect(summary).toHaveTextContent(/1\s*task open today/i);
    expect(summary).toHaveTextContent(/2\s*entries this week/i);

    expect(screen.getByRole("link", { name: "Open tasks" })).toHaveAttribute(
      "href",
      "/tasks",
    );
  });

  it("renders empty states when there are no shortcuts or tasks due today", () => {
    renderDashboard(
      [],
      [makeTask({ id: "t3", title: "Tomorrow task", dueDate: "2026-12-19" })],
    );

    const shortcutsPanel = screen.getByRole("heading", { name: "Top shortcuts" })
      .closest("section")!;
    expect(within(shortcutsPanel).getByText("No shortcuts yet")).toBeInTheDocument();
    expect(
      within(shortcutsPanel).getByRole("link", { name: "Add shortcuts" }),
    ).toHaveAttribute("href", "/shortcuts");

    const tasksPanel = screen.getByRole("heading", { name: "Today's tasks" })
      .closest("section")!;
    expect(within(tasksPanel).getByText("Nothing due today")).toBeInTheDocument();
    const openTaskLinks = within(tasksPanel).getAllByRole("link", { name: "Open tasks" });
    expect(openTaskLinks.length).toBeGreaterThan(0);
    for (const link of openTaskLinks) {
      expect(link).toHaveAttribute("href", "/tasks");
    }

    const summary = screen.getByLabelText("Home summary");
    expect(summary).toHaveTextContent(/0\s*visits/i);
    expect(summary).toHaveTextContent(/0\s*tasks open today/i);
  });

  it("shows the current week with today highlighted and up to three entries per day", () => {
    const tasks = [
      makeTask({ id: "t1", title: "First", dueDate: "2026-12-18" }),
      makeTask({ id: "t2", title: "Second", dueDate: "2026-12-18", energy: "high" }),
      makeTask({ id: "t3", title: "Third", dueDate: "2026-12-18", energy: "low" }),
      makeTask({
        id: "t4",
        title: "Fourth",
        dueDate: "2026-12-18",
        status: "done",
        completedAt: "2026-12-18T09:00:00.000Z",
      }),
      makeTask({ id: "t5", title: "Monday task", dueDate: "2026-12-14" }),
    ];
    renderDashboard([], tasks);

    const weekPanel = screen
      .getByRole("heading", { name: /13–19 December 2026/ })
      .closest("section")!;
    expect(within(weekPanel).getByRole("link", { name: "Open calendar" })).toHaveAttribute(
      "href",
      "/calendar",
    );

    const days = within(weekPanel).getByRole("list", { name: "This week's calendar" });
    const dayItems = Array.from(days.children) as HTMLElement[];
    expect(dayItems).toHaveLength(7);

    const today = dayItems[5];
    expect(today.className).toContain("home-week-day--today");
    expect(within(today).getByText("Fri")).toBeInTheDocument();
    expect(within(today).getByText("18")).toBeInTheDocument();
    expect(within(today).getByText("Today")).toBeInTheDocument();
    const todayEntries = within(today).getAllByRole("listitem");
    expect(todayEntries).toHaveLength(4);
    expect(todayEntries[3]).toHaveTextContent("+1 more");
    expect(within(today).getByText("Fourth").className).toContain(
      "home-week-entry--done",
    );

    const monday = dayItems[1];
    expect(monday.className).not.toContain("home-week-day--today");
    expect(within(monday).getByText("Monday task")).toBeInTheDocument();

    expect(within(dayItems[0]).getByText("Free")).toBeInTheDocument();
    expect(within(dayItems[0]).queryByText("Today")).not.toBeInTheDocument();
  });

  it("shows an empty projects panel with links to Projects", () => {
    renderDashboard();

    const projectsPanel = screen
      .getByRole("heading", { level: 2, name: "Projects" })
      .closest("section")!;
    expect(within(projectsPanel).getByText("No projects yet")).toBeInTheDocument();
    expect(within(projectsPanel).getByRole("link", { name: "Open projects" })).toHaveAttribute(
      "href",
      "/projects",
    );
    expect(within(projectsPanel).getByRole("link", { name: "Add a project" })).toHaveAttribute(
      "href",
      "/projects",
    );
  });

  it("lists projects sorted by status and due date, capped at four", () => {
    const project = (overrides: Partial<Project>) =>
      makeProject({
        roles: [
          {
            id: "r1",
            title: "Lead",
            notes: "",
            personId: "person1",
            personIds: ["person1"],
          },
        ],
        ...overrides,
      });
    const projects = [
      project({ id: "p1", name: "Completed one", status: "completed" }),
      project({ id: "p2", name: "Paused one", status: "paused", dueDate: "2026-12-01" }),
      project({
        id: "p3",
        name: "Latest active",
        status: "active",
        dueDate: "2026-12-31",
        tasks: [
          {
            id: "t1",
            title: "Draft plan",
            tags: ["launch"],
            timeMinutes: 45,
            energy: "high",
            dueDate: "2026-12-20",
            status: "done",
            completedAt: "2026-12-18T10:00:00.000Z",
            roleId: "r1",
            assigneeId: "person1",
            createdAt: "2026-12-17T09:00:00.000Z",
            updatedAt: "2026-12-17T09:00:00.000Z",
          },
          {
            id: "t2",
            title: "Ship it",
            tags: ["launch"],
            timeMinutes: 30,
            energy: "medium",
            dueDate: "2026-12-21",
            status: "open",
            completedAt: null,
            roleId: null,
            assigneeId: null,
            createdAt: "2026-12-17T09:00:00.000Z",
            updatedAt: "2026-12-17T09:00:00.000Z",
          },
        ],
      }),
      project({ id: "p4", name: "Later active", status: "active", dueDate: "2026-12-20" }),
      project({ id: "p5", name: "Earliest active", status: "active", dueDate: "2026-12-10" }),
    ];
    renderDashboard([], [], projects);

    const projectsPanel = screen
      .getByRole("heading", { level: 2, name: "Projects" })
      .closest("section")!;
    expect(
      within(projectsPanel).getByRole("link", { name: "Open projects" }),
    ).toHaveAttribute("href", "/projects");

    const list = within(projectsPanel).getByRole("list", { name: "Projects on Home" });
    const items = within(list).getAllByRole("listitem");
    expect(items).toHaveLength(4);
    expect(items.map((item) => within(item).getByRole("heading").textContent)).toEqual([
      "Earliest active",
      "Later active",
      "Latest active",
      "Paused one",
    ]);
    expect(within(list).queryByText("Completed one")).not.toBeInTheDocument();

    const activeCard = items[2];
    expect(within(activeCard).getByRole("link")).toHaveAttribute("href", "/projects/p3");
    expect(within(activeCard).getByRole("progressbar", { name: "Latest active task progress" }))
      .toHaveAttribute("aria-valuenow", "50");
    expect(activeCard).toHaveTextContent("1/2");
    expect(activeCard).toHaveTextContent("1 open task");
    expect(activeCard).toHaveTextContent("Active");
    expect(activeCard).toHaveTextContent("1 Dec 2026");
    expect(activeCard).toHaveTextContent("31 Dec 2026");

    expect(within(projectsPanel).getByText(/Showing 4 of 5 projects/)).toBeInTheDocument();
  });
});
