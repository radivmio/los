// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Person } from "@/lib/domain/person";
import type { Project } from "@/lib/domain/project";
import type { Task } from "@/lib/domain/task";
import { TasksClient } from "./TasksClient";

const fetchMock = vi.fn();
const refresh = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh }),
}));

beforeEach(() => {
  fetchMock.mockReset();
  refresh.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

function makeTask(overrides: Partial<Task> = {}): Task {
  return {
    id: "t1",
    title: "Call the bank",
    tags: ["admin", "phone"],
    timeMinutes: 30,
    energy: "medium",
    dueDate: "2026-12-20",
    status: "open",
    completedAt: null,
    createdAt: "2026-12-17T09:00:00.000Z",
    updatedAt: "2026-12-17T09:00:00.000Z",
    ...overrides,
  };
}

function makePerson(id: string, name: string, role: string): Person {
  return {
    id,
    name,
    role,
    createdAt: "2026-12-01T09:00:00.000Z",
    updatedAt: "2026-12-01T09:00:00.000Z",
    evaluation: null,
  };
}

const people: Person[] = [
  makePerson("person1", "Maya Okafor", "Designer"),
  makePerson("person2", "Noah Silva", "Engineer"),
];

function makeProject(overrides: Partial<Project> = {}): Project {
  return {
    id: "p1",
    name: "Website relaunch",
    description: "New marketing site",
    status: "active",
    startDate: "2026-12-01",
    dueDate: "2026-12-31",
    roles: [{ id: "r1", title: "Lead", notes: "Runs the plan", personId: "person1" }],
    tasks: [],
    createdAt: "2026-12-17T09:00:00.000Z",
    updatedAt: "2026-12-17T09:00:00.000Z",
    ...overrides,
  };
}

async function fillTaskForm(
  user: ReturnType<typeof userEvent.setup>,
  overrides: {
    title?: string;
    tags?: string;
    time?: string;
    energy?: string;
    dueDate?: string;
  } = {},
) {
  await user.type(screen.getByLabelText("Title"), overrides.title ?? "Call the bank");
  await user.type(screen.getByLabelText("Tags"), overrides.tags ?? "admin, phone");
  await user.type(screen.getByLabelText("Time needed (min)"), overrides.time ?? "45");
  await user.selectOptions(screen.getByLabelText("Energy needed"), overrides.energy ?? "medium");
  fireEvent.change(screen.getByLabelText("Due date"), {
    target: { value: overrides.dueDate ?? "2026-12-20" },
  });
}

describe("TasksClient", () => {
  it("shows the empty inbox state and summary", () => {
    render(<TasksClient initialTasks={[]} />);

    expect(screen.getByRole("heading", { level: 1, name: "Inbox" })).toBeInTheDocument();
    expect(screen.getByText("No tasks yet")).toBeInTheDocument();
    expect(screen.queryByRole("searchbox")).not.toBeInTheDocument();
    const summary = screen.getByLabelText("Inbox summary");
    expect(summary).toHaveTextContent(/0\s*tasks/i);
    expect(summary).toHaveTextContent(/0m/i);
    expect(summary).toHaveTextContent(/0\s*tags/i);
  });

  it("renders tasks sorted by due date with tags, time, energy, and due date", () => {
    const later = makeTask({
      id: "t2",
      title: "Later task",
      tags: ["someday"],
      timeMinutes: 30,
      energy: "low",
      dueDate: "2026-12-25",
    });
    const sooner = makeTask({
      id: "t1",
      title: "Call the bank",
      tags: ["admin", "phone"],
      timeMinutes: 90,
      energy: "high",
      dueDate: "2026-12-18",
    });
    render(<TasksClient initialTasks={[later, sooner]} />);

    const list = screen.getByRole("list", { name: "Inbox tasks" });
    const items = within(list).getAllByRole("listitem");
    expect(items).toHaveLength(2);
    expect(items[0]).toHaveTextContent("Call the bank");
    expect(items[0]).toHaveTextContent("#admin");
    expect(items[0]).toHaveTextContent("#phone");
    expect(items[0]).toHaveTextContent("18 Dec 2026");
    expect(items[0]).toHaveTextContent("1h 30m");
    expect(items[0]).toHaveTextContent("High");
    expect(items[1]).toHaveTextContent("Later task");
    expect(items[1]).toHaveTextContent("30m");
    expect(items[1]).toHaveTextContent("Low");

    const summary = screen.getByLabelText("Inbox summary");
    expect(summary).toHaveTextContent(/2\s*tasks/i);
    expect(summary).toHaveTextContent(/2h/i);
    expect(summary).toHaveTextContent(/3\s*tags/i);
  });

  it("filters tasks by title or tag and lets the search be cleared", async () => {
    const user = userEvent.setup();
    const bank = makeTask({ id: "t1", title: "Call the bank", tags: ["admin", "phone"] });
    const groceries = makeTask({ id: "t2", title: "Buy groceries", tags: ["errand"] });
    render(<TasksClient initialTasks={[bank, groceries]} />);

    const search = screen.getByRole("searchbox", { name: "Search tasks" });
    await user.type(search, "phone");
    expect(screen.getByText("Call the bank")).toBeInTheDocument();
    expect(screen.queryByText("Buy groceries")).not.toBeInTheDocument();

    await user.clear(search);
    await user.type(search, "grocer");
    expect(screen.getByText("Buy groceries")).toBeInTheDocument();
    expect(screen.queryByText("Call the bank")).not.toBeInTheDocument();

    await user.clear(search);
    await user.type(search, "nothing matches");
    expect(screen.getByText("No matches for “nothing matches”")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Clear search" }));
    expect(screen.getByText("Call the bank")).toBeInTheDocument();
    expect(screen.getByText("Buy groceries")).toBeInTheDocument();
  });

  it("validates every required field before calling the API", async () => {
    const user = userEvent.setup();
    render(<TasksClient initialTasks={[]} />);

    await user.click(screen.getByRole("button", { name: "Add task" }));

    expect(screen.getByText("Title is required.")).toBeInTheDocument();
    expect(screen.getByText("Add at least one tag.")).toBeInTheDocument();
    expect(screen.getByText("Time needed is required.")).toBeInTheDocument();
    expect(screen.getByText("Energy needed is required.")).toBeInTheDocument();
    expect(screen.getByText("Due date is required.")).toBeInTheDocument();
    expect(screen.getByLabelText("Title")).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByLabelText("Energy needed")).toHaveAttribute("aria-invalid", "true");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("adds a task, normalizes tags, clears the form, and updates the inbox", async () => {
    const user = userEvent.setup();
    const created = makeTask({
      id: "t9",
      title: "Call the bank",
      tags: ["deep work", "writing"],
      timeMinutes: 45,
      energy: "medium",
      dueDate: "2026-12-20",
    });
    fetchMock.mockResolvedValueOnce(Response.json({ task: created }, { status: 201 }));

    render(<TasksClient initialTasks={[makeTask({ id: "later", dueDate: "2026-12-25" })]} />);
    await fillTaskForm(user, { tags: "Deep Work, #writing, deep work", time: "45" });
    await user.click(screen.getByRole("button", { name: "Add task" }));

    expect(await screen.findByText("Call the bank added to your inbox.")).toBeInTheDocument();
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/tasks");
    expect(init.method).toBe("POST");
    expect(JSON.parse(String(init.body))).toEqual({
      title: "Call the bank",
      tags: ["deep work", "writing"],
      timeMinutes: 45,
      energy: "medium",
      dueDate: "2026-12-20",
      status: "open",
    });

    expect(screen.getByLabelText("Title")).toHaveValue("");
    expect(screen.getByLabelText("Tags")).toHaveValue("");
    expect(screen.getByLabelText("Time needed (min)")).toHaveValue(null);
    expect(screen.getByLabelText("Energy needed")).toHaveValue("");
    expect(screen.getByLabelText("Due date")).toHaveValue("");

    const list = screen.getByRole("list", { name: "Inbox tasks" });
    const items = within(list).getAllByRole("listitem");
    expect(items).toHaveLength(2);
    expect(items[0]).toHaveTextContent("Call the bank");
    expect(items[0]).toHaveTextContent("#deep work");
    expect(items[0]).toHaveTextContent("#writing");
    expect(items[0]).toHaveTextContent("20 Dec 2026");
    expect(items[0]).toHaveTextContent("45m");
    expect(items[0]).toHaveTextContent("Medium");
  });

  it("shows server field errors and keeps the typed values", async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValueOnce(
      Response.json(
        {
          error: {
            code: "VALIDATION_ERROR",
            message: "Please fix the highlighted fields.",
            fields: { timeMinutes: "Time needed must be a whole number of minutes from 1 to 1440." },
          },
        },
        { status: 400 },
      ),
    );

    render(<TasksClient initialTasks={[]} />);
    await fillTaskForm(user);
    await user.click(screen.getByRole("button", { name: "Add task" }));

    expect(
      await screen.findByText("Time needed must be a whole number of minutes from 1 to 1440."),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Title")).toHaveValue("Call the bank");
    expect(screen.getByLabelText("Time needed (min)")).toHaveValue(45);
    expect(screen.getByText("No tasks yet")).toBeInTheDocument();
  });

  it("shows a form alert when the API fails without field errors", async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValueOnce(
      Response.json(
        { error: { code: "INTERNAL_ERROR", message: "Something went wrong on our side." } },
        { status: 500 },
      ),
    );

    render(<TasksClient initialTasks={[]} />);
    await fillTaskForm(user);
    await user.click(screen.getByRole("button", { name: "Add task" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Something went wrong on our side.",
    );
  });

  it("removes a task from the inbox", async () => {
    const user = userEvent.setup();
    const task = makeTask();
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 204 }));

    render(<TasksClient initialTasks={[task]} />);
    await user.click(screen.getByRole("button", { name: "Remove Call the bank" }));
    await user.click(
      within(screen.getByRole("alertdialog")).getByRole("button", {
        name: "Yes, remove Call the bank",
      }),
    );

    expect(await screen.findByText("Call the bank removed from your inbox.")).toBeInTheDocument();
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/tasks/t1");
    expect(init.method).toBe("DELETE");
    expect(screen.queryByText("Call the bank")).not.toBeInTheDocument();
    expect(screen.getByText("No tasks yet")).toBeInTheDocument();
  });

  it("keeps the task and reports the error when removal fails", async () => {
    const user = userEvent.setup();
    const task = makeTask();
    fetchMock.mockResolvedValueOnce(
      Response.json(
        { error: { code: "NOT_FOUND", message: "Task not found." } },
        { status: 404 },
      ),
    );

    render(<TasksClient initialTasks={[task]} />);
    await user.click(screen.getByRole("button", { name: "Remove Call the bank" }));
    await user.click(
      within(screen.getByRole("alertdialog")).getByRole("button", {
        name: "Yes, remove Call the bank",
      }),
    );

    expect(await screen.findByRole("alert")).toHaveTextContent("Task not found.");
    expect(screen.getByText("Call the bank")).toBeInTheDocument();
    expect(screen.getByRole("alertdialog")).toBeInTheDocument();
  });

  it("marks a task done, shows the done state, and reopens it", async () => {
    const user = userEvent.setup();
    const task = makeTask();
    const doneTask = makeTask({
      status: "done",
      completedAt: "2026-12-18T10:00:00.000Z",
    });
    fetchMock
      .mockResolvedValueOnce(Response.json({ task: doneTask }))
      .mockResolvedValueOnce(Response.json({ task }));

    render(<TasksClient initialTasks={[task]} />);
    await user.click(screen.getByRole("button", { name: "Mark Call the bank as done" }));

    expect(await screen.findByText("Call the bank marked done.")).toBeInTheDocument();
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/tasks/t1");
    expect(init.method).toBe("PATCH");
    expect(JSON.parse(String(init.body))).toEqual({
      title: "Call the bank",
      tags: ["admin", "phone"],
      timeMinutes: 30,
      energy: "medium",
      dueDate: "2026-12-20",
      status: "done",
    });

    const list = screen.getByRole("list", { name: "Inbox tasks" });
    const item = within(list).getByRole("listitem");
    expect(item).toHaveClass("task-card--done");
    expect(item).toHaveTextContent("Done");
    expect(screen.getByRole("button", { name: "Mark Call the bank as open" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );

    await user.click(screen.getByRole("button", { name: "Mark Call the bank as open" }));
    expect(await screen.findByText("Call the bank marked open.")).toBeInTheDocument();
    const [, reopenInit] = fetchMock.mock.calls[1] as [string, RequestInit];
    expect(JSON.parse(String(reopenInit.body))).toMatchObject({ status: "open" });
    expect(within(list).getByRole("listitem")).not.toHaveClass("task-card--done");
  });

  it("filters tasks by status with counts", async () => {
    const user = userEvent.setup();
    const open = makeTask({ id: "t1", title: "Call the bank", status: "open" });
    const done = makeTask({
      id: "t2",
      title: "Send invoice",
      status: "done",
      completedAt: "2026-12-18T10:00:00.000Z",
    });
    render(<TasksClient initialTasks={[open, done]} />);

    const filters = screen.getByRole("group", { name: "Filter tasks by status" });
    expect(within(filters).getByRole("button", { name: /All/ })).toHaveTextContent("2");
    expect(within(filters).getByRole("button", { name: /Open/ })).toHaveTextContent("1");
    expect(within(filters).getByRole("button", { name: /Done/ })).toHaveTextContent("1");

    await user.click(within(filters).getByRole("button", { name: /Open/ }));
    expect(screen.getByText("Call the bank")).toBeInTheDocument();
    expect(screen.queryByText("Send invoice")).not.toBeInTheDocument();

    await user.click(within(filters).getByRole("button", { name: /Done/ }));
    expect(screen.queryByText("Call the bank")).not.toBeInTheDocument();
    expect(screen.getByText("Send invoice")).toBeInTheDocument();

    await user.click(within(filters).getByRole("button", { name: /All/ }));
    expect(screen.getByText("Call the bank")).toBeInTheDocument();
    expect(screen.getByText("Send invoice")).toBeInTheDocument();
  });

  it("keeps the task unchanged and reports the error when toggling fails", async () => {
    const user = userEvent.setup();
    const task = makeTask();
    fetchMock.mockResolvedValueOnce(
      Response.json(
        { error: { code: "INTERNAL_ERROR", message: "Something went wrong on our side." } },
        { status: 500 },
      ),
    );

    render(<TasksClient initialTasks={[task]} />);
    await user.click(screen.getByRole("button", { name: "Mark Call the bank as done" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Something went wrong on our side.",
    );
    expect(screen.getByRole("button", { name: "Mark Call the bank as done" })).toHaveAttribute(
      "aria-pressed",
      "false",
    );
  });

  it("edits an inbox task in place and keeps its status", async () => {
    const user = userEvent.setup();
    const task = makeTask({
      status: "done",
      completedAt: "2026-12-17T10:00:00.000Z",
    });
    const updated = makeTask({
      title: "Call the credit union",
      tags: ["admin", "money"],
      timeMinutes: 20,
      energy: "low",
      dueDate: "2026-12-22",
      status: "done",
      completedAt: "2026-12-17T10:00:00.000Z",
    });
    fetchMock.mockResolvedValueOnce(Response.json({ task: updated }));

    render(
      <TasksClient
        initialTasks={[task]}
        projects={[makeProject()]}
        people={people}
      />,
    );
    await user.click(screen.getByRole("button", { name: "Edit Call the bank" }));
    const form = within(screen.getByRole("form", { name: "Edit Call the bank" }));

    await user.clear(form.getByLabelText("Title"));
    await user.type(form.getByLabelText("Title"), "Call the credit union");
    await user.clear(form.getByLabelText("Tags"));
    await user.type(form.getByLabelText("Tags"), "admin, money");
    await user.clear(form.getByLabelText("Time needed (min)"));
    await user.type(form.getByLabelText("Time needed (min)"), "20");
    await user.selectOptions(form.getByLabelText("Energy needed"), "low");
    fireEvent.change(form.getByLabelText("Due date"), {
      target: { value: "2026-12-22" },
    });
    await user.click(form.getByRole("button", { name: "Save task" }));

    expect(await screen.findByText("Call the credit union updated.")).toBeInTheDocument();
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/tasks/t1");
    expect(init.method).toBe("PATCH");
    expect(JSON.parse(String(init.body))).toEqual({
      title: "Call the credit union",
      tags: ["admin", "money"],
      timeMinutes: 20,
      energy: "low",
      dueDate: "2026-12-22",
      status: "done",
    });
    expect(
      screen.getByRole("heading", { level: 3, name: "Call the credit union" }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("form", { name: "Edit Call the bank" })).not.toBeInTheDocument();
    expect(refresh).not.toHaveBeenCalled();
  });

  it("moves an inbox task to a project with a role and assignee", async () => {
    const user = userEvent.setup();
    const task = makeTask({
      title: "Draft plan",
      tags: ["launch"],
      timeMinutes: 45,
      energy: "high",
      dueDate: "2026-12-20",
    });
    const project = makeProject();
    fetchMock.mockResolvedValueOnce(Response.json({ project }, { status: 201 }));

    render(
      <TasksClient
        initialTasks={[task]}
        projects={[project]}
        people={people}
      />,
    );
    await user.click(screen.getByRole("button", { name: "Edit Draft plan" }));
    const form = within(screen.getByRole("form", { name: "Edit Draft plan" }));

    await user.selectOptions(form.getByLabelText("Project"), "p1");
    expect(
      form.getByText("Saving moves this task out of Inbox and onto Website relaunch."),
    ).toBeInTheDocument();
    await user.selectOptions(form.getByLabelText("Role"), "r1");
    expect(form.getByLabelText("Assigned to")).toHaveValue("person1");
    await user.click(form.getByRole("button", { name: "Save task" }));

    expect(await screen.findByText("Draft plan moved to Website relaunch.")).toBeInTheDocument();
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/projects/p1/tasks");
    expect(init.method).toBe("POST");
    expect(JSON.parse(String(init.body))).toEqual({
      title: "Draft plan",
      tags: ["launch"],
      timeMinutes: 45,
      energy: "high",
      dueDate: "2026-12-20",
      status: "open",
      roleId: "r1",
      assigneeId: "person1",
      fromTaskId: "t1",
    });
    expect(screen.queryByRole("list", { name: "Inbox tasks" })).not.toBeInTheDocument();
    expect(screen.getByText("No tasks yet")).toBeInTheDocument();
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("validates edited task fields before calling the API and can cancel", async () => {
    const user = userEvent.setup();
    render(
      <TasksClient
        initialTasks={[makeTask()]}
        projects={[makeProject()]}
        people={people}
      />,
    );
    await user.click(screen.getByRole("button", { name: "Edit Call the bank" }));
    const form = within(screen.getByRole("form", { name: "Edit Call the bank" }));

    await user.clear(form.getByLabelText("Title"));
    await user.clear(form.getByLabelText("Tags"));
    await user.click(form.getByRole("button", { name: "Save task" }));

    expect(form.getByText("Title is required.")).toBeInTheDocument();
    expect(form.getByText("Add at least one tag.")).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();

    await user.click(form.getByRole("button", { name: "Cancel" }));
    expect(
      screen.getByRole("heading", { level: 3, name: "Call the bank" }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("form", { name: "Edit Call the bank" })).not.toBeInTheDocument();
  });

  it("keeps the edit form open and reports API errors when saving fails", async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValueOnce(
      Response.json(
        {
          error: {
            code: "VALIDATION_ERROR",
            message: "Please fix the highlighted fields.",
            fields: { fromTaskId: "This task is already on the project." },
          },
        },
        { status: 400 },
      ),
    );

    render(
      <TasksClient
        initialTasks={[makeTask()]}
        projects={[makeProject()]}
        people={people}
      />,
    );
    await user.click(screen.getByRole("button", { name: "Edit Call the bank" }));
    const form = within(screen.getByRole("form", { name: "Edit Call the bank" }));
    await user.selectOptions(form.getByLabelText("Project"), "p1");
    await user.click(form.getByRole("button", { name: "Save task" }));

    expect(await form.findByRole("alert")).toHaveTextContent(
      "This task is already on the project.",
    );
    expect(form.getByLabelText("Title")).toHaveValue("Call the bank");
    expect(refresh).not.toHaveBeenCalled();
  });
});
