// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Person } from "@/lib/domain/person";
import type { Project } from "@/lib/domain/project";
import { ProjectDetail } from "./ProjectDetail";

const fetchMock = vi.fn();
const push = vi.fn();
const refresh = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push, refresh }),
}));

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

beforeEach(() => {
  fetchMock.mockReset();
  push.mockReset();
  refresh.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

const TODAY = "2026-12-18";

const people: Person[] = [
  {
    id: "person1",
    name: "Maya Okafor",
    role: "Designer",
    createdAt: "2026-12-01T09:00:00.000Z",
    updatedAt: "2026-12-01T09:00:00.000Z",
    evaluation: null,
  },
  {
    id: "person2",
    name: "Noah Silva",
    role: "Engineer",
    createdAt: "2026-12-01T09:00:00.000Z",
    updatedAt: "2026-12-01T09:00:00.000Z",
    evaluation: null,
  },
  {
    id: "person3",
    name: "Zoe Park",
    role: "Researcher",
    createdAt: "2026-12-01T09:00:00.000Z",
    updatedAt: "2026-12-01T09:00:00.000Z",
    evaluation: null,
  },
];

function makeProject(overrides: Partial<Project> = {}): Project {
  return {
    id: "p1",
    name: "Website relaunch",
    description: "New marketing site",
    status: "active",
    startDate: "2026-12-01",
    dueDate: "2026-12-31",
    roles: [
      {
        id: "r1",
        title: "Lead",
        notes: "Runs the plan",
        personId: "person1",
        personIds: ["person1"],
      },
    ],
    tasks: [
      {
        id: "t1",
        title: "Draft plan",
        tags: ["launch", "content"],
        timeMinutes: 45,
        energy: "high",
        dueDate: "2026-12-20",
        status: "open",
        completedAt: null,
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
        status: "done",
        completedAt: "2026-12-10T09:00:00.000Z",
        roleId: null,
        assigneeId: "person2",
        createdAt: "2026-12-17T09:00:00.000Z",
        updatedAt: "2026-12-17T09:00:00.000Z",
      },
    ],
    createdAt: "2026-12-17T09:00:00.000Z",
    updatedAt: "2026-12-17T09:00:00.000Z",
    ...overrides,
  };
}

function renderDetail(project: Project = makeProject()) {
  return render(
    <ProjectDetail
      project={project}
      people={people}
      todayKey={TODAY}
      initialMonth={{ year: 2026, month: 11 }}
    />,
  );
}

describe("ProjectDetail", () => {
  it("renders the header, summary stats, and Tasks tab by default", () => {
    renderDetail();

    expect(screen.getByRole("heading", { level: 1, name: "Website relaunch" })).toBeInTheDocument();
    expect(screen.getByText("New marketing site")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Projects/ })).toHaveAttribute("href", "/projects");

    const summary = screen.getByLabelText("Project summary");
    expect(summary).toHaveTextContent(/1\s*role/i);
    expect(summary).toHaveTextContent(/2\s*people/i);
    expect(summary).toHaveTextContent(/1\s*open task/i);
    expect(summary).toHaveTextContent(/1\s*done task/i);
    expect(summary).toHaveTextContent(/50%/);

    expect(screen.getByRole("tab", { name: "Tasks" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tab", { name: "Roles & people" })).toHaveAttribute(
      "aria-selected",
      "false",
    );

    const list = screen.getByRole("list", { name: "Project tasks" });
    const items = within(list)
      .getAllByRole("listitem")
      .filter((item) => item.classList.contains("task-card"));
    expect(items).toHaveLength(2);
    expect(items[0]).toHaveTextContent("Draft plan");
    expect(items[0]).toHaveTextContent("#launch");
    expect(items[0]).toHaveTextContent("#content");
    expect(items[0]).toHaveTextContent("20 Dec 2026");
    expect(items[0]).toHaveTextContent("45m");
    expect(items[0]).toHaveTextContent("High");
    expect(items[0]).toHaveTextContent("Lead");
    expect(items[0]).toHaveTextContent("Maya Okafor");
    expect(items[1]).toHaveTextContent("Ship it");
  });

  it("filters project tasks by status", async () => {
    const user = userEvent.setup();
    renderDetail();

    const filters = screen.getByRole("group", { name: "Filter project tasks" });
    await user.click(within(filters).getByRole("button", { name: /Open/ }));
    expect(screen.getByText("Draft plan")).toBeInTheDocument();
    expect(screen.queryByText("Ship it")).not.toBeInTheDocument();

    await user.click(within(filters).getByRole("button", { name: /Done/ }));
    expect(screen.getByText("Ship it")).toBeInTheDocument();
    expect(screen.queryByText("Draft plan")).not.toBeInTheDocument();
  });

  it("switches to Roles & people and lists roles with assignees", async () => {
    const user = userEvent.setup();
    renderDetail();

    await user.click(screen.getByRole("tab", { name: "Roles & people" }));
    expect(screen.getByRole("heading", { name: "Add a role" })).toBeInTheDocument();
    const roles = screen.getByRole("list", { name: "Project roles" });
    const items = within(roles).getAllByRole("listitem");
    expect(items).toHaveLength(1);
    expect(items[0]).toHaveTextContent("Lead");
    expect(items[0]).toHaveTextContent("1 task");
    expect(items[0]).toHaveTextContent("Runs the plan");
    expect(items[0]).toHaveTextContent("Maya Okafor");
    expect(items[0]).toHaveTextContent("Designer");
  });

  it("adds a project task through the API and shows it", async () => {
    const user = userEvent.setup();
    const updated = makeProject({
      tasks: [
        ...makeProject().tasks,
        {
          id: "t3",
          title: "Launch email",
          tags: ["email"],
          timeMinutes: 20,
          energy: "low",
          dueDate: "2026-12-22",
          status: "open",
          completedAt: null,
          roleId: "r1",
          assigneeId: "person2",
          createdAt: "2026-12-18T10:00:00.000Z",
          updatedAt: "2026-12-18T10:00:00.000Z",
        },
      ],
    });
    fetchMock.mockResolvedValueOnce(Response.json({ project: updated }));

    renderDetail();
    const form = screen.getByRole("heading", { name: "Add a task" }).closest("section")!;
    const scope = within(form);

    await user.type(scope.getByLabelText("Title"), "Launch email");
    await user.type(scope.getByLabelText("Tags"), "email");
    fireEvent.change(scope.getByLabelText("Due date"), { target: { value: "2026-12-22" } });
    await user.type(scope.getByLabelText("Time needed (min)"), "20");
    await user.selectOptions(scope.getByLabelText("Energy needed"), "low");
    await user.selectOptions(scope.getByLabelText("Role"), "r1");
    expect(scope.getByLabelText("Assigned to")).toHaveValue("person1");
    await user.selectOptions(scope.getByLabelText("Assigned to"), "person2");
    await user.click(scope.getByRole("button", { name: "Add task" }));

    expect(await screen.findByText("Launch email added to this project.")).toBeInTheDocument();
    expect(screen.getByText("Launch email")).toBeInTheDocument();
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/projects/p1/tasks");
    expect(init.method).toBe("POST");
    expect(JSON.parse(String(init.body))).toEqual({
      title: "Launch email",
      tags: ["email"],
      timeMinutes: 20,
      energy: "low",
      dueDate: "2026-12-22",
      status: "open",
      roleId: "r1",
      assigneeId: "person2",
    });
  });

  it("binds shared roles to the first holder in the task form and when adding a person", async () => {
    const user = userEvent.setup();
    const project = makeProject({
      roles: [
        {
          id: "r1",
          title: "Lead",
          notes: "Runs the plan",
          personId: "person1",
          personIds: ["person1", "person2"],
        },
        {
          id: "r2",
          title: "Engineer",
          notes: "Builds it",
          personId: "person2",
          personIds: ["person2"],
        },
      ],
    });
    const updated: Project = {
      ...project,
      tasks: project.tasks.map((task) =>
        task.id === "t1"
          ? { ...task, extraAssignments: [{ personId: "person2", roleId: "r1" }] }
          : task,
      ),
    };
    fetchMock.mockResolvedValueOnce(Response.json({ project: updated }));

    renderDetail(project);
    const addForm = screen.getByRole("heading", { name: "Add a task" }).closest("section")!;
    const scope = within(addForm);
    await user.selectOptions(scope.getByLabelText("Role"), "r1");
    expect(scope.getByLabelText("Assigned to")).toHaveValue("person1");

    await user.selectOptions(scope.getByLabelText("Assigned to"), "");
    await user.selectOptions(scope.getByLabelText("Role"), "r2");
    expect(scope.getByLabelText("Assigned to")).toHaveValue("person2");

    const addPerson = screen.getByLabelText("Add person to Draft plan");
    expect(within(addPerson).getByRole("option", { name: "Noah Silva" })).toBeInTheDocument();
    await user.selectOptions(addPerson, "person2");
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/projects/p1/tasks/t1");
    expect(init.method).toBe("PATCH");
    expect(JSON.parse(String(init.body))).toMatchObject({
      title: "Draft plan",
      roleId: "r1",
      assigneeId: "person1",
      extraAssignments: [{ personId: "person2", roleId: "r1" }],
    });
    expect(await screen.findByText("Draft plan assignments updated.")).toBeInTheDocument();
  });

  it("validates the task form and surfaces API errors", async () => {
    const user = userEvent.setup();
    renderDetail();
    const form = screen.getByRole("heading", { name: "Add a task" }).closest("section")!;
    const scope = within(form);

    await user.click(scope.getByRole("button", { name: "Add task" }));
    expect(scope.getByText("Title is required.")).toBeInTheDocument();
    expect(scope.getByText("Add at least one tag.")).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();

    fetchMock.mockResolvedValueOnce(
      Response.json(
        {
          error: {
            code: "VALIDATION_ERROR",
            fields: { title: "A task with that title exists." },
          },
        },
        { status: 400 },
      ),
    );
    await user.type(scope.getByLabelText("Title"), "Launch email");
    await user.type(scope.getByLabelText("Tags"), "email");
    await user.type(scope.getByLabelText("Time needed (min)"), "20");
    await user.selectOptions(scope.getByLabelText("Energy needed"), "low");
    await user.click(scope.getByRole("button", { name: "Add task" }));
    expect(await scope.findByText("A task with that title exists.")).toBeInTheDocument();
  });

  it("validates the role form and adds a role shared by multiple people", async () => {
    const user = userEvent.setup();
    const updated = makeProject({
      roles: [
        ...makeProject().roles,
        {
          id: "r2",
          title: "Designer",
          notes: "Owns visuals",
          personId: "person1",
          personIds: ["person1", "person2"],
        },
      ],
    });
    fetchMock.mockResolvedValueOnce(Response.json({ project: updated }, { status: 201 }));

    renderDetail();
    await user.click(screen.getByRole("tab", { name: "Roles & people" }));
    const form = screen.getByRole("heading", { name: "Add a role" }).closest("section")!;
    const scope = within(form);

    await user.click(scope.getByRole("button", { name: "Add role" }));
    expect(scope.getByText("Role title is required.")).toBeInTheDocument();

    await user.type(scope.getByLabelText("Role title"), "Designer");
    await user.click(scope.getByRole("checkbox", { name: /Maya Okafor/ }));
    await user.click(scope.getByRole("checkbox", { name: /Noah Silva/ }));
    await user.type(scope.getByLabelText(/Notes/), "Owns visuals");
    await user.click(scope.getByRole("button", { name: "Add role" }));

    expect(await screen.findByText("Designer added to this project.")).toBeInTheDocument();
    const roles = screen.getByRole("list", { name: "Project roles" });
    const roleCards = within(roles)
      .getAllByRole("listitem")
      .filter((item) => item.classList.contains("project-role-card"));
    expect(roleCards).toHaveLength(2);
    expect(roleCards[1]).toHaveTextContent("Maya Okafor");
    expect(roleCards[1]).toHaveTextContent("Noah Silva");

    const formStatus = within(form).getByRole("status");
    expect(formStatus).toHaveTextContent("Designer added to this project.");
    expect(scope.getByRole("checkbox", { name: /Maya Okafor/ })).not.toBeChecked();
    expect(scope.getByRole("checkbox", { name: /Noah Silva/ })).not.toBeChecked();

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/projects/p1/roles");
    expect(init.method).toBe("POST");
    expect(JSON.parse(String(init.body))).toEqual({
      title: "Designer",
      notes: "Owns visuals",
      personId: "person1",
      personIds: ["person1", "person2"],
    });
  });

  it("edits a role's shared people and removes a role from the list", async () => {
    const user = userEvent.setup();
    const shared = makeProject({
      roles: [
        {
          id: "r1",
          title: "Lead",
          notes: "Runs the plan",
          personId: "person1",
          personIds: ["person1", "person2"],
        },
      ],
    });
    const renamed = makeProject({
      roles: [
        {
          id: "r1",
          title: "Project lead",
          notes: "Updated",
          personId: "person2",
          personIds: ["person2"],
        },
      ],
    });
    const removed = makeProject({ roles: [] });
    fetchMock
      .mockResolvedValueOnce(Response.json({ project: renamed }))
      .mockResolvedValueOnce(Response.json({ project: removed }));

    renderDetail(shared);
    await user.click(screen.getByRole("tab", { name: "Roles & people" }));
    await user.click(screen.getByRole("button", { name: "Edit Lead" }));
    const roles = screen.getByRole("list", { name: "Project roles" });
    const editForm = within(roles);
    const maya = editForm.getByRole("checkbox", { name: /Maya Okafor/ });
    const noah = editForm.getByRole("checkbox", { name: /Noah Silva/ });
    expect(maya).toBeChecked();
    expect(noah).toBeChecked();

    await user.clear(editForm.getByLabelText("Role title"));
    await user.type(editForm.getByLabelText("Role title"), "Project lead");
    await user.click(maya);
    await user.clear(editForm.getByLabelText(/Notes/));
    await user.type(editForm.getByLabelText(/Notes/), "Updated");
    await user.click(editForm.getByRole("button", { name: "Save role" }));

    expect(await screen.findByText("Project lead updated.")).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 3, name: "Project lead" })).toBeInTheDocument();
    const roleItem = within(roles).getByRole("listitem");
    expect(within(roleItem).getByText("Noah Silva")).toBeInTheDocument();
    expect(within(roleItem).queryByText("Maya Okafor")).not.toBeInTheDocument();
    const [patchUrl, patchInit] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(patchUrl).toBe("/api/projects/p1/roles/r1");
    expect(patchInit.method).toBe("PATCH");
    expect(JSON.parse(String(patchInit.body))).toEqual({
      title: "Project lead",
      notes: "Updated",
      personId: "person2",
      personIds: ["person2"],
    });

    await user.click(screen.getByRole("button", { name: "Remove Project lead" }));
    const dialog = screen.getByRole("alertdialog");
    await user.click(
      within(dialog).getByRole("button", { name: "Yes, remove Project lead" }),
    );
    expect(await screen.findByText("No roles on this project yet")).toBeInTheDocument();
    expect(fetchMock.mock.calls[1][0]).toBe("/api/projects/p1/roles/r1");
    expect((fetchMock.mock.calls[1][1] as RequestInit).method).toBe("DELETE");
  });

  it("shows every person holding a role once without a second selector", async () => {
    const user = userEvent.setup();
    const shared = makeProject({
      roles: [
        {
          id: "r1",
          title: "Lead",
          notes: "Runs the plan",
          personId: "person1",
          personIds: ["person1", "person2", "person1"],
        },
      ],
      tasks: [],
    });
    renderDetail(shared);
    await user.click(screen.getByRole("tab", { name: "Roles & people" }));

    const roles = screen.getByRole("list", { name: "Project roles" });
    const item = within(roles).getByRole("listitem");
    expect(within(item).getAllByText("Maya Okafor")).toHaveLength(1);
    expect(within(item).getAllByText("Designer")).toHaveLength(1);
    expect(within(item).getAllByText("Noah Silva")).toHaveLength(1);
    expect(within(item).getAllByText("Engineer")).toHaveLength(1);
    expect(within(item).queryByRole("combobox")).not.toBeInTheDocument();
    expect(within(item).queryByLabelText("Assigned people")).not.toBeInTheDocument();

    const meta = screen.getByText(/people assigned/);
    expect(meta).toHaveTextContent("1 role · 2 people assigned");
  });

  it("shows missing-person markers on a shared role and lets Edit remove them", async () => {
    const user = userEvent.setup();
    const withMissing = makeProject({
      roles: [
        {
          id: "r1",
          title: "Lead",
          notes: "",
          personId: "person1",
          personIds: ["person1", "ghost"],
        },
      ],
      tasks: [],
    });
    renderDetail(withMissing);
    await user.click(screen.getByRole("tab", { name: "Roles & people" }));
    const roles = screen.getByRole("list", { name: "Project roles" });
    const item = within(roles).getByRole("listitem");
    expect(within(item).getByText("Assigned person is no longer in People.")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Edit Lead" }));
    const editForm = within(roles);
    const ghost = editForm.getByRole("checkbox", { name: /Missing person/ });
    expect(ghost).toBeChecked();
    expect(editForm.getByText(/No longer in People · ghost/)).toBeInTheDocument();
    await user.click(ghost);
    expect(ghost).not.toBeChecked();
  });

  it("shows multiple assignees, counts roles across extras, and lists them in the agenda", async () => {
    const user = userEvent.setup();
    const base = makeProject();
    const multiProject = makeProject({
      roles: [
        ...base.roles,
        {
          id: "r2",
          title: "Engineer",
          notes: "Builds it",
          personId: "person2",
          personIds: ["person2"],
        },
      ],
      tasks: [
        {
          ...base.tasks[0],
          extraAssignments: [{ personId: "person2", roleId: "r2" }],
        },
        base.tasks[1],
      ],
    });
    const toggled = makeProject({
      ...multiProject,
      tasks: multiProject.tasks.map((task) =>
        task.id === "t1"
          ? { ...task, status: "done", completedAt: "2026-12-18T12:00:00.000Z" }
          : task,
      ),
    });
    fetchMock.mockResolvedValueOnce(Response.json({ project: toggled }));

    renderDetail(multiProject);

    const list = screen.getByRole("list", { name: "Project tasks" });
    const [firstTask] = within(list)
      .getAllByRole("listitem")
      .filter((item) => item.classList.contains("task-card"));
    const peopleList = within(firstTask).getByRole("list", {
      name: "People assigned to Draft plan",
    });
    const peopleItems = within(peopleList)
      .getAllByRole("listitem")
      .map((item) => item.textContent ?? "");
    expect(peopleItems).toHaveLength(2);
    expect(peopleItems[0]).toContain("Maya Okafor");
    expect(peopleItems[0]).toContain("Lead");
    expect(peopleItems[1]).toContain("Noah Silva");
    expect(peopleItems[1]).toContain("Engineer");

    await user.click(screen.getByRole("button", { name: "Mark Draft plan as done" }));
    expect(await screen.findByText("Draft plan marked done.")).toBeInTheDocument();
    const [, toggleInit] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(JSON.parse(String(toggleInit.body))).toMatchObject({
      roleId: "r1",
      assigneeId: "person1",
      extraAssignments: [{ personId: "person2", roleId: "r2" }],
    });

    await user.click(screen.getByRole("tab", { name: "Roles & people" }));
    const roles = screen.getByRole("list", { name: "Project roles" });
    const roleItems = within(roles).getAllByRole("listitem");
    expect(roleItems[0]).toHaveTextContent("Lead");
    expect(roleItems[0]).toHaveTextContent("1 task");
    expect(roleItems[1]).toHaveTextContent("Engineer");
    expect(roleItems[1]).toHaveTextContent("1 task");

    await user.click(screen.getByRole("tab", { name: "Calendar" }));
    const grid = screen.getByRole("grid", { name: "Website relaunch — December 2026" });
    await user.click(
      within(grid).getByRole("gridcell", { name: /Sunday, 20 December 2026/ }),
    );
    const agenda = screen.getByRole("complementary", { name: /Sunday, 20 December 2026/ });
    expect(agenda).toHaveTextContent("Lead, Engineer");
    expect(agenda).toHaveTextContent("Maya Okafor, Noah Silva");
    expect(agenda).toHaveTextContent("Project task");
    const doneStatus = agenda.querySelector(".status-chip--visible");
    expect(doneStatus).not.toBeNull();
    expect(doneStatus).toHaveTextContent("Done");
    expect(agenda.querySelector(".status-chip--open")).toBeNull();
  });

  it("shows read-only assignment roles, adds a person, and rebinds the role when the person changes", async () => {
    const user = userEvent.setup();
    const base = makeProject();
    const projectWithRoles = makeProject({
      roles: [
        ...base.roles,
        {
          id: "r2",
          title: "Engineer",
          notes: "Builds it",
          personId: "person2",
          personIds: ["person2"],
        },
        {
          id: "r3",
          title: "Designer",
          notes: "Shapes it",
          personId: "person3",
          personIds: ["person3"],
        },
      ],
    });
    const withNoah = makeProject({
      ...projectWithRoles,
      tasks: projectWithRoles.tasks.map((task) =>
        task.id === "t1"
          ? {
              ...task,
              extraAssignments: [{ personId: "person2", roleId: "r2" }],
            }
          : task,
      ),
    });
    const withZoe = makeProject({
      ...projectWithRoles,
      tasks: projectWithRoles.tasks.map((task) =>
        task.id === "t1"
          ? {
              ...task,
              extraAssignments: [{ personId: "person3", roleId: "r3" }],
            }
          : task,
      ),
    });
    const zoeOnly = makeProject({
      ...projectWithRoles,
      tasks: projectWithRoles.tasks.map((task) =>
        task.id === "t1"
          ? {
              ...task,
              roleId: "r3",
              assigneeId: "person3",
              extraAssignments: [],
            }
          : task,
      ),
    });
    fetchMock
      .mockResolvedValueOnce(Response.json({ project: withNoah }))
      .mockResolvedValueOnce(Response.json({ project: withZoe }))
      .mockResolvedValueOnce(Response.json({ project: zoeOnly }));

    renderDetail(projectWithRoles);

    const addPerson = screen.getByLabelText("Add person to Draft plan");
    expect(
      within(addPerson).queryByRole("option", { name: "Maya Okafor" }),
    ).not.toBeInTheDocument();
    await user.selectOptions(addPerson, "person2");
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    const [addUrl, addInit] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(addUrl).toBe("/api/projects/p1/tasks/t1");
    expect(addInit.method).toBe("PATCH");
    expect(JSON.parse(String(addInit.body))).toMatchObject({
      title: "Draft plan",
      roleId: "r1",
      assigneeId: "person1",
      extraAssignments: [{ personId: "person2", roleId: "r2" }],
    });
    expect(await screen.findByText("Draft plan assignments updated.")).toBeInTheDocument();

    const peopleList = await screen.findByRole("list", {
      name: "People assigned to Draft plan",
    });
    expect(within(peopleList).getAllByRole("listitem")).toHaveLength(2);
    expect(screen.getByLabelText("Person for Draft plan assignment 1")).toHaveValue(
      "person1",
    );
    const firstRole = screen.getByLabelText("Role for Draft plan assignment 1");
    expect(firstRole.tagName).toBe("SPAN");
    expect(firstRole).toHaveTextContent("Lead");
    expect(screen.getByLabelText("Person for Draft plan assignment 2")).toHaveValue(
      "person2",
    );
    const secondRole = screen.getByLabelText("Role for Draft plan assignment 2");
    expect(secondRole.tagName).toBe("SPAN");
    expect(secondRole).toHaveTextContent("Engineer");
    expect(within(peopleList).queryByRole("combobox", { name: /Role for/ })).not.toBeInTheDocument();
    expect(
      within(addPerson).getByRole("option", { name: "Zoe Park" }),
    ).toBeInTheDocument();

    await user.selectOptions(
      screen.getByLabelText("Person for Draft plan assignment 2"),
      "person3",
    );
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    const [, personInit] = fetchMock.mock.calls[1] as [string, RequestInit];
    expect(JSON.parse(String(personInit.body))).toMatchObject({
      roleId: "r1",
      assigneeId: "person1",
      extraAssignments: [{ personId: "person3", roleId: "r3" }],
    });
    expect(
      await screen.findByLabelText("Role for Draft plan assignment 2"),
    ).toHaveTextContent("Designer");

    await user.click(screen.getByRole("button", { name: "Remove Maya Okafor from Draft plan" }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(3));
    const [, removeInit] = fetchMock.mock.calls[2] as [string, RequestInit];
    expect(JSON.parse(String(removeInit.body))).toMatchObject({
      roleId: "r3",
      assigneeId: "person3",
      extraAssignments: [],
    });
    expect(await screen.findByText("Draft plan assignments updated.")).toBeInTheDocument();
    expect(screen.getByLabelText("Person for Draft plan assignment 1")).toHaveValue(
      "person3",
    );
    const remainingRole = screen.getByLabelText("Role for Draft plan assignment 1");
    expect(remainingRole.tagName).toBe("SPAN");
    expect(remainingRole).toHaveTextContent("Designer");
  });

  it("toggles a task done, removes a task, and handles calendar entries", async () => {
    const user = userEvent.setup();
    const project = makeProject();
    const doneProject = makeProject({
      tasks: project.tasks.map((task) =>
        task.id === "t1"
          ? { ...task, status: "done", completedAt: "2026-12-18T12:00:00.000Z" }
          : task,
      ),
    });
    const removedProject = makeProject({
      tasks: doneProject.tasks.filter((task) => task.id !== "t1"),
    });
    fetchMock
      .mockResolvedValueOnce(Response.json({ project: doneProject }))
      .mockResolvedValueOnce(Response.json({ project: removedProject }));

    renderDetail();

    await user.click(screen.getByRole("button", { name: "Mark Draft plan as done" }));
    expect(await screen.findByText("Draft plan marked done.")).toBeInTheDocument();
    const [toggleUrl, toggleInit] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(toggleUrl).toBe("/api/projects/p1/tasks/t1");
    expect(toggleInit.method).toBe("PATCH");
    expect(JSON.parse(String(toggleInit.body))).toMatchObject({
      title: "Draft plan",
      status: "done",
      roleId: "r1",
      assigneeId: "person1",
    });

    await user.click(screen.getByRole("button", { name: "Remove Draft plan" }));
    const dialog = screen.getByRole("alertdialog");
    await user.click(within(dialog).getByRole("button", { name: "Yes, remove Draft plan" }));
    expect(await screen.findByText("Draft plan removed from this project.")).toBeInTheDocument();
    expect(screen.queryByText("Draft plan")).not.toBeInTheDocument();
    expect(fetchMock.mock.calls[1][0]).toBe("/api/projects/p1/tasks/t1");
    expect((fetchMock.mock.calls[1][1] as RequestInit).method).toBe("DELETE");

    await user.click(screen.getByRole("tab", { name: "Calendar" }));
    const grid = screen.getByRole("grid", { name: "Website relaunch — December 2026" });
    const dayCell = within(grid).getByRole("gridcell", { name: /Monday, 21 December 2026/ });
    expect(dayCell).toHaveTextContent("Ship it");
    await user.click(dayCell);
    const agenda = screen.getByRole("complementary", { name: /Monday, 21 December 2026/ });
    expect(agenda).toHaveTextContent("1 entry");
    expect(within(agenda).getByRole("heading", { name: "Ship it" })).toBeInTheDocument();
    expect(agenda).toHaveTextContent("Noah Silva");
    expect(agenda).toHaveTextContent("Project task");
    const doneStatus = agenda.querySelector(".status-chip--visible");
    expect(doneStatus).not.toBeNull();
    expect(doneStatus).toHaveTextContent("Done");
    expect(agenda.querySelector(".status-chip--open")).toBeNull();
  });

  it("edits and deletes the project", async () => {
    const user = userEvent.setup();
    const updated = makeProject({ name: "Relaunch v2", status: "paused" });
    fetchMock
      .mockResolvedValueOnce(Response.json({ project: updated }))
      .mockResolvedValueOnce(new Response(null, { status: 204 }));

    renderDetail();
    await user.click(screen.getByRole("button", { name: "Edit project" }));
    const form = screen.getByRole("form", { name: "Edit project details" });
    const scope = within(form);

    await user.clear(scope.getByLabelText("Name"));
    await user.type(scope.getByLabelText("Name"), "Relaunch v2");
    await user.selectOptions(scope.getByLabelText("Status"), "paused");
    await user.click(scope.getByRole("button", { name: "Save changes" }));

    expect(await screen.findByText("Project details updated.")).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1, name: "Relaunch v2" })).toBeInTheDocument();
    const [patchUrl, patchInit] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(patchUrl).toBe("/api/projects/p1");
    expect(patchInit.method).toBe("PATCH");
    expect(JSON.parse(String(patchInit.body))).toEqual({
      name: "Relaunch v2",
      description: "New marketing site",
      status: "paused",
      startDate: "2026-12-01",
      dueDate: "2026-12-31",
    });

    await user.click(screen.getByRole("button", { name: "Remove project" }));
    const dialog = screen.getByRole("alertdialog");
    await user.click(
      within(dialog).getByRole("button", { name: "Yes, remove Relaunch v2" }),
    );
    await waitFor(() => {
      expect(push).toHaveBeenCalledWith("/projects");
    });
    expect(refresh).toHaveBeenCalledTimes(1);
    const [deleteUrl, deleteInit] = fetchMock.mock.calls[1] as [string, RequestInit];
    expect(deleteUrl).toBe("/api/projects/p1");
    expect(deleteInit.method).toBe("DELETE");
  });
});
