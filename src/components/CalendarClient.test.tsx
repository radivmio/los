// @vitest-environment jsdom
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { Project, ProjectTask } from "@/lib/domain/project";
import type { Task } from "@/lib/domain/task";
import { CalendarClient } from "./CalendarClient";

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

function makeTask(overrides: Partial<Task> = {}): Task {
  return {
    id: "t1",
    title: "Call the bank",
    tags: ["admin", "phone"],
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

const TODAY = "2026-12-17";
const DECEMBER = { year: 2026, month: 11 };

function renderCalendar(tasks: Task[] = [], projects: Project[] = []) {
  return render(
    <CalendarClient
      initialTasks={tasks}
      projects={projects}
      todayKey={TODAY}
      initialMonth={DECEMBER}
    />,
  );
}

describe("CalendarClient", () => {
  it("renders the month grid with tasks on their due dates", () => {
    const tasks = [
      makeTask({ id: "t1", title: "Call the bank", dueDate: "2026-12-18" }),
      makeTask({ id: "t2", title: "Pay rent", dueDate: "2026-12-18", energy: "high" }),
      makeTask({ id: "t3", title: "New year task", dueDate: "2027-01-05" }),
    ];
    renderCalendar(tasks);

    expect(screen.getByRole("heading", { level: 1, name: "December 2026" })).toBeInTheDocument();
    const summary = screen.getByLabelText("Calendar summary");
    expect(summary).toHaveTextContent(/2\s*entries/i);
    expect(summary).toHaveTextContent(/3\s*total tasks/i);

    const grid = screen.getByRole("grid", { name: "December 2026" });
    expect(within(grid).getAllByRole("row")).toHaveLength(6);
    expect(within(grid).getAllByRole("gridcell")).toHaveLength(42);

    const day = screen.getByRole("gridcell", {
      name: "Friday, 18 December 2026, 2 entries",
    });
    expect(day).toHaveTextContent("Call the bank");
    expect(day).toHaveTextContent("Pay rent");
    expect(day).toHaveAttribute("aria-selected", "false");

    const today = screen.getByRole("gridcell", {
      name: "Thursday, 17 December 2026, 0 entries",
    });
    expect(today).toHaveClass("calendar-day--today");
    expect(today).toHaveAttribute("aria-selected", "true");
  });

  it("shows the selected day's entries with tags, time, energy, and a link to Tasks", async () => {
    const user = userEvent.setup();
    renderCalendar([
      makeTask({ id: "t1", title: "Call the bank", dueDate: "2026-12-18" }),
      makeTask({
        id: "t2",
        title: "Pay rent",
        tags: ["money"],
        timeMinutes: 15,
        energy: "high",
        dueDate: "2026-12-18",
      }),
    ]);

    await user.click(
      screen.getByRole("gridcell", { name: "Friday, 18 December 2026, 2 entries" }),
    );

    expect(
      screen.getByRole("heading", { level: 2, name: "Friday, 18 December 2026" }),
    ).toBeInTheDocument();
    const agenda = screen.getByRole("list", { name: "Entries for 2026-12-18" });
    const items = within(agenda).getAllByRole("listitem");
    expect(items).toHaveLength(2);
    expect(items[0]).toHaveTextContent("Call the bank");
    expect(items[0]).toHaveTextContent("#admin");
    expect(items[0]).toHaveTextContent("#phone");
    expect(items[0]).toHaveTextContent("30m");
    expect(items[0]).toHaveTextContent("Medium");
    expect(items[1]).toHaveTextContent("Pay rent");
    expect(items[1]).toHaveTextContent("#money");
    expect(items[1]).toHaveTextContent("15m");
    expect(items[1]).toHaveTextContent("High");
    for (const item of items) {
      const openStatus = item.querySelector(".status-chip--open");
      expect(openStatus).not.toBeNull();
      expect(openStatus).toHaveTextContent("Open");
      expect(item).not.toHaveClass("calendar-agenda__item--done");
    }
    const links = within(agenda).getAllByRole("link", { name: "Open in Tasks" });
    expect(links[0]).toHaveAttribute("href", "/tasks");

    const firstSections = items[0].querySelectorAll(".calendar-agenda__section");
    expect(
      [...firstSections].map((section) => section.className),
    ).toEqual([
      "calendar-agenda__section calendar-agenda__section--tags",
      "calendar-agenda__section calendar-agenda__section--meta",
      "calendar-agenda__section calendar-agenda__section--action",
    ]);
    expect(firstSections[0]).toHaveTextContent("#admin");
    expect(firstSections[1]).toHaveTextContent("Time");
    expect(firstSections[1]).toHaveTextContent("30m");
    expect(firstSections[1]).toHaveTextContent("Energy");
    expect(firstSections[1]).toHaveTextContent("Medium");
    expect(items[0]).toHaveClass("calendar-agenda__item--medium");
    expect(items[1]).toHaveClass("calendar-agenda__item--high");
  });

  it("starts on today and shows the empty state for a day with no tasks", () => {
    renderCalendar([makeTask({ id: "t1", title: "Call the bank", dueDate: "2026-12-18" })]);

    expect(
      screen.getByRole("heading", { level: 2, name: "Thursday, 17 December 2026" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Nothing scheduled.")).toBeInTheDocument();
    expect(
      screen.getByText("No tasks due on this day. Pick another day or add one from the Tasks inbox."),
    ).toBeInTheDocument();
  });

  it("navigates between months and back to Today", async () => {
    const user = userEvent.setup();
    renderCalendar([
      makeTask({ id: "t1", title: "Call the bank", dueDate: "2026-12-18" }),
      makeTask({ id: "t3", title: "New year task", dueDate: "2027-01-05" }),
    ]);

    await user.click(screen.getByRole("button", { name: "Next month, January 2027" }));
    expect(screen.getByRole("heading", { level: 1, name: "January 2027" })).toBeInTheDocument();
    expect(screen.getByRole("grid", { name: "January 2027" })).toBeInTheDocument();
    expect(
      screen.getByRole("gridcell", { name: "Tuesday, 5 January 2027, 1 entry" }),
    ).toHaveTextContent("New year task");
    expect(screen.getByLabelText("Calendar summary")).toHaveTextContent(/1\s*entry/i);

    await user.click(screen.getByRole("button", { name: "Next month, February 2027" }));
    expect(screen.getByRole("heading", { level: 1, name: "February 2027" })).toBeInTheDocument();
    expect(screen.getByText("Nothing scheduled.")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Today" }));
    expect(screen.getByRole("heading", { level: 1, name: "December 2026" })).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 2, name: "Thursday, 17 December 2026" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Today" })).toBeDisabled();

    await user.click(screen.getByRole("button", { name: "Previous month, November 2026" }));
    expect(screen.getByRole("heading", { level: 1, name: "November 2026" })).toBeInTheDocument();
  });

  it("collapses busy days after three entries", () => {
    const tasks = Array.from({ length: 5 }, (_, index) =>
      makeTask({
        id: `t${index}`,
        title: `Task ${index + 1}`,
        dueDate: "2026-12-18",
      }),
    );
    renderCalendar(tasks);

    const day = screen.getByRole("gridcell", {
      name: "Friday, 18 December 2026, 5 entries",
    });
    expect(day).toHaveTextContent("+2 more");
    expect(day).not.toHaveTextContent("Task 5");
  });

  it("marks done tasks as done in the grid and agenda", async () => {
    const user = userEvent.setup();
    renderCalendar([
      makeTask({
        id: "t1",
        title: "Call the bank",
        dueDate: "2026-12-18",
        status: "done",
        completedAt: "2026-12-18T10:00:00.000Z",
      }),
      makeTask({ id: "t2", title: "Pay rent", dueDate: "2026-12-18" }),
    ]);

    const day = screen.getByRole("gridcell", {
      name: "Friday, 18 December 2026, 2 entries",
    });
    expect(day).toHaveTextContent("Call the bank");
    expect(day).toHaveTextContent("Pay rent");

    await user.click(day);
    const agenda = screen.getByRole("list", { name: "Entries for 2026-12-18" });
    const items = within(agenda).getAllByRole("listitem");
    expect(items[0]).toHaveTextContent("Call the bank");
    expect(items[0]).toHaveTextContent("Done");
    expect(items[0].querySelector(".status-chip--visible")).toHaveTextContent("Done");
    expect(items[0].querySelector(".status-chip--open")).toBeNull();
    expect(items[1]).not.toHaveTextContent("Done");
    expect(items[1].querySelector(".status-chip--open")).toHaveTextContent("Open");
    expect(items[1].querySelector(".status-chip--visible")).toBeNull();

    const doneTitle = items[0].querySelector(".calendar-agenda__title");
    expect(doneTitle).not.toBeNull();
    expect(doneTitle).toHaveClass("calendar-agenda__title--done");
    expect(items[0]).toHaveClass("calendar-agenda__item--done");
    const openTitle = items[1].querySelector(".calendar-agenda__title");
    expect(openTitle).not.toHaveClass("calendar-agenda__title--done");
    expect(items[1]).not.toHaveClass("calendar-agenda__item--done");
    expect(
      within(day).getByText("Call the bank", { selector: ".calendar-entry" }),
    ).toHaveClass("calendar-entry--done");
  });

  it("shows delegated project tasks in the grid marked as delegated", () => {
    const tasks = [
      makeTask({ id: "t1", title: "Call the bank", dueDate: "2026-12-18" }),
    ];
    const projects = [
      makeProject({
        tasks: [
          makeProjectTask({ id: "pt1", title: "Draft the brief", dueDate: "2026-12-18" }),
          makeProjectTask({ id: "pt2", title: "New year project task", dueDate: "2027-01-05" }),
        ],
      }),
    ];
    renderCalendar(tasks, projects);

    const summary = screen.getByLabelText("Calendar summary");
    expect(summary).toHaveTextContent(/2\s*entries/i);
    expect(summary).toHaveTextContent(/3\s*total tasks/i);

    const day = screen.getByRole("gridcell", {
      name: "Friday, 18 December 2026, 2 entries",
    });
    expect(day).toHaveTextContent("Call the bank");
    expect(day).toHaveTextContent("Draft the brief");
    const delegatedEntry = within(day).getByText("Draft the brief", {
      selector: ".calendar-entry",
    });
    expect(delegatedEntry).toHaveClass("calendar-entry--delegated");
    expect(delegatedEntry).toHaveAttribute("title", "Delegated · Kitchen remodel · Open");
    expect(delegatedEntry.querySelector(".calendar-entry__badge")).toHaveTextContent("Delegated");
    const inboxEntry = within(day).getByText("Call the bank", {
      selector: ".calendar-entry",
    });
    expect(inboxEntry).not.toHaveClass("calendar-entry--delegated");
    expect(inboxEntry.querySelector(".calendar-entry__badge")).toBeNull();

    expect(
      screen.getByRole("gridcell", { name: "Tuesday, 5 January 2027, 1 entry" }),
    ).toHaveTextContent("New year project task");
  });

  it("shows delegated project details and project link in the selected-day agenda", async () => {
    const user = userEvent.setup();
    renderCalendar(
      [makeTask({ id: "t1", title: "Call the bank", dueDate: "2026-12-18" })],
      [
        makeProject({
          id: "proj1",
          name: "Kitchen remodel",
          tasks: [
            makeProjectTask({
              id: "pt1",
              title: "Draft the brief",
              tags: ["writing", "deep-work"],
              timeMinutes: 45,
              energy: "high",
              dueDate: "2026-12-18",
            }),
          ],
        }),
      ],
    );

    await user.click(
      screen.getByRole("gridcell", { name: "Friday, 18 December 2026, 2 entries" }),
    );

    const agenda = screen.getByRole("list", { name: "Entries for 2026-12-18" });
    const items = within(agenda).getAllByRole("listitem");
    expect(items).toHaveLength(2);
    expect(items[0]).toHaveTextContent("Call the bank");
    expect(items[0]).toHaveTextContent("Task");
    const inboxOpenStatus = items[0].querySelector(".status-chip--open");
    expect(inboxOpenStatus).not.toBeNull();
    expect(inboxOpenStatus).toHaveTextContent("Open");
    expect(
      within(items[0]).getByRole("link", { name: "Open in Tasks" }),
    ).toHaveAttribute("href", "/tasks");

    expect(items[1]).toHaveTextContent("Draft the brief");
    expect(items[1]).toHaveTextContent("Delegated");
    expect(items[1]).toHaveTextContent("Kitchen remodel");
    expect(items[1]).toHaveTextContent("#writing");
    expect(items[1]).toHaveTextContent("#deep-work");
    expect(items[1]).toHaveTextContent("45m");
    expect(items[1]).toHaveTextContent("High");
    expect(items[1]).toHaveClass("calendar-agenda__item--high");
    const delegatedChip = items[1].querySelector(".role-chip--delegated");
    expect(delegatedChip).not.toBeNull();
    expect(delegatedChip).toHaveTextContent("Delegated · Kitchen remodel");
    const openStatus = items[1].querySelector(".status-chip--open");
    expect(openStatus).not.toBeNull();
    expect(openStatus).toHaveTextContent("Open");
    expect(items[1]).not.toHaveClass("calendar-agenda__item--done");
    expect(items[1].querySelector(".status-chip--visible")).toBeNull();
    expect(
      within(items[1]).getByRole("link", { name: "Open project" }),
    ).toHaveAttribute("href", "/projects/proj1");
    expect(
      within(items[1]).queryByRole("link", { name: "Open in Tasks" }),
    ).toBeNull();
  });

  it("marks done delegated project tasks as done in the grid and agenda", async () => {
    const user = userEvent.setup();
    renderCalendar(
      [],
      [
        makeProject({
          tasks: [
            makeProjectTask({
              id: "pt1",
              title: "Draft the brief",
              dueDate: "2026-12-18",
              status: "done",
              completedAt: "2026-12-18T10:00:00.000Z",
            }),
          ],
        }),
      ],
    );

    const day = screen.getByRole("gridcell", {
      name: "Friday, 18 December 2026, 1 entry",
    });
    const entry = within(day).getByText("Draft the brief", {
      selector: ".calendar-entry",
    });
    expect(entry).toHaveClass("calendar-entry--done");
    expect(entry).toHaveClass("calendar-entry--delegated");

    await user.click(day);
    const agenda = screen.getByRole("list", { name: "Entries for 2026-12-18" });
    const item = within(agenda).getByRole("listitem");
    expect(item).toHaveTextContent("Draft the brief");
    expect(item).toHaveTextContent("Done");
    expect(item).toHaveTextContent("Delegated · Kitchen remodel");
    const doneStatus = item.querySelector(".status-chip--visible");
    expect(doneStatus).not.toBeNull();
    expect(doneStatus).toHaveTextContent("Done");
    expect(item.querySelector(".status-chip--open")).toBeNull();
    expect(item.querySelectorAll(".calendar-agenda__chips .status-chip")).toHaveLength(1);
    expect(item).toHaveClass("calendar-agenda__item--done");
    expect(item.querySelector(".calendar-agenda__title")).toHaveClass(
      "calendar-agenda__title--done",
    );
    expect(entry).toHaveAttribute("title", "Delegated · Kitchen remodel · Done");
    expect(
      within(item).getByRole("link", { name: "Open project" }),
    ).toHaveAttribute("href", "/projects/proj1");
  });

  it("sorts delegated and inbox entries together by title on a shared day", async () => {
    const user = userEvent.setup();
    renderCalendar(
      [makeTask({ id: "t1", title: "Zebra admin", dueDate: "2026-12-18" })],
      [
        makeProject({
          tasks: [
            makeProjectTask({ id: "pt1", title: "Alpha project", dueDate: "2026-12-18" }),
          ],
        }),
      ],
    );

    await user.click(
      screen.getByRole("gridcell", { name: "Friday, 18 December 2026, 2 entries" }),
    );
    const agenda = screen.getByRole("list", { name: "Entries for 2026-12-18" });
    const items = within(agenda).getAllByRole("listitem");
    expect(items[0]).toHaveTextContent("Alpha project");
    expect(items[0]).toHaveTextContent("Delegated");
    expect(items[0].querySelector(".status-chip--open")).toHaveTextContent("Open");
    expect(items[1]).toHaveTextContent("Zebra admin");
    expect(items[1]).toHaveTextContent("Task");
    expect(items[1].querySelector(".status-chip--open")).toHaveTextContent("Open");
  });
});
