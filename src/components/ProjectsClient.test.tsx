// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Project } from "@/lib/domain/project";
import { ProjectsClient } from "./ProjectsClient";

const fetchMock = vi.fn();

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
  vi.stubGlobal("fetch", fetchMock);
});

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
        notes: "",
        personId: "person1",
        personIds: ["person1"],
      },
    ],
    tasks: [
      {
        id: "t1",
        title: "Draft plan",
        tags: ["launch"],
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
        completedAt: "2026-12-18T09:00:00.000Z",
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

describe("ProjectsClient", () => {
  it("shows the empty project state and summary", () => {
    render(<ProjectsClient initialProjects={[]} todayKey="2026-12-18" />);

    expect(screen.getByRole("heading", { level: 1, name: "Projects" })).toBeInTheDocument();
    expect(screen.getByText("No projects yet")).toBeInTheDocument();
    expect(screen.queryByRole("searchbox", { name: "Search projects" })).not.toBeInTheDocument();
    const summary = screen.getByLabelText("Projects summary");
    expect(summary).toHaveTextContent(/0\s*projects/i);
    expect(summary).toHaveTextContent(/0\s*active/i);
    expect(summary).toHaveTextContent(/0\s*open tasks/i);
  });

  it("renders projects sorted by status then due date with counts and progress", () => {
    const active = makeProject({ id: "p1", name: "Active one", dueDate: "2026-12-20" });
    const completed = makeProject({
      id: "p2",
      name: "Done one",
      status: "completed",
      dueDate: "2026-12-01",
      roles: [],
      tasks: [],
    });
    render(<ProjectsClient initialProjects={[completed, active]} todayKey="2026-12-18" />);

    const list = screen.getByRole("list", { name: "Projects" });
    const items = within(list).getAllByRole("listitem");
    expect(items).toHaveLength(2);
    expect(items[0]).toHaveTextContent("Active one");
    expect(items[0]).toHaveTextContent("New marketing site");
    expect(items[0]).toHaveTextContent("1 open task");
    expect(
      within(items[0]).getByRole("progressbar", { name: "Active one task progress" }),
    ).toHaveAttribute("aria-valuenow", "50");
    expect(items[1]).toHaveTextContent("Done one");
    expect(items[1]).toHaveTextContent("No tasks yet");

    const summary = screen.getByLabelText("Projects summary");
    expect(summary).toHaveTextContent(/2\s*projects/i);
    expect(summary).toHaveTextContent(/1\s*active/i);
    expect(summary).toHaveTextContent(/1\s*open tasks/i);
  });

  it("filters by name or description and clears the search", async () => {
    const user = userEvent.setup();
    const alpha = makeProject({ id: "p1", name: "Alpha launch", description: "Website" });
    const beta = makeProject({ id: "p2", name: "Beta launch", description: "Mobile app" });
    render(<ProjectsClient initialProjects={[alpha, beta]} todayKey="2026-12-18" />);

    const search = screen.getByRole("searchbox", { name: "Search projects" });
    await user.type(search, "mobile");
    expect(screen.getByText("Beta launch")).toBeInTheDocument();
    expect(screen.queryByText("Alpha launch")).not.toBeInTheDocument();

    await user.clear(search);
    await user.type(search, "nothing matches");
    expect(screen.getByText("No matches for “nothing matches”")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Clear search" }));
    expect(screen.getByText("Alpha launch")).toBeInTheDocument();
    expect(screen.getByText("Beta launch")).toBeInTheDocument();
  });

  it("validates the new project form before sending", async () => {
    const user = userEvent.setup();
    render(<ProjectsClient initialProjects={[]} todayKey="2026-12-18" />);

    await user.click(screen.getByRole("button", { name: "Create project" }));
    expect(screen.getByText("Name is required.")).toBeInTheDocument();
    expect(screen.getByText("Due date is required.")).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("creates a project, prepends it to the list, and resets the form", async () => {
    const user = userEvent.setup();
    const created = makeProject({ id: "new", name: "Launch plan", dueDate: "2026-12-30" });
    fetchMock.mockResolvedValueOnce(Response.json({ project: created }, { status: 201 }));

    render(<ProjectsClient initialProjects={[]} todayKey="2026-12-18" />);

    await user.type(screen.getByLabelText("Name"), "Launch plan");
    await user.type(screen.getByLabelText(/Description/), "Shipping the thing");
    await user.selectOptions(screen.getByLabelText("Status"), "paused");
    const dueDate = screen.getByLabelText("Due date");
    fireEvent.change(dueDate, { target: { value: "2026-12-30" } });
    await user.click(screen.getByRole("button", { name: "Create project" }));

    await waitFor(() => {
      expect(screen.getByRole("link", { name: /Launch plan/ })).toHaveAttribute(
        "href",
        "/projects/new",
      );
    });
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/projects");
    expect(init.method).toBe("POST");
    expect(JSON.parse(String(init.body))).toEqual({
      name: "Launch plan",
      description: "Shipping the thing",
      status: "paused",
      startDate: "2026-12-18",
      dueDate: "2026-12-30",
    });
    expect(screen.getByLabelText("Name")).toHaveValue("");
    expect(screen.getByText("Launch plan created.")).toBeInTheDocument();
  });

  it("shows server field errors and form errors from a failed create", async () => {
    const user = userEvent.setup();
    fetchMock
      .mockResolvedValueOnce(
        Response.json(
          {
            error: {
              code: "VALIDATION_ERROR",
              message: "Invalid project",
              fields: { name: "A project with this name already exists." },
            },
          },
          { status: 400 },
        ),
      )
      .mockResolvedValueOnce(
        Response.json(
          { error: { code: "INTERNAL_ERROR", message: "Storage is down." } },
          { status: 500 },
        ),
      );

    render(<ProjectsClient initialProjects={[]} todayKey="2026-12-18" />);

    await user.type(screen.getByLabelText("Name"), "Launch plan");
    fireEvent.change(screen.getByLabelText("Due date"), { target: { value: "2026-12-30" } });
    await user.click(screen.getByRole("button", { name: "Create project" }));
    expect(
      await screen.findByText("A project with this name already exists."),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Create project" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Storage is down.");
  });

  it("disables the submit button while creating", async () => {
    const user = userEvent.setup();
    let resolveResponse: (response: Response) => void = () => undefined;
    fetchMock.mockReturnValueOnce(
      new Promise<Response>((resolve) => {
        resolveResponse = resolve;
      }),
    );

    render(<ProjectsClient initialProjects={[]} todayKey="2026-12-18" />);
    await user.type(screen.getByLabelText("Name"), "Launch plan");
    fireEvent.change(screen.getByLabelText("Due date"), { target: { value: "2026-12-30" } });
    await user.click(screen.getByRole("button", { name: "Create project" }));

    const busy = await screen.findByRole("button", { name: "Creating…" });
    expect(busy).toBeDisabled();

    resolveResponse(Response.json({ project: makeProject({ id: "new" }) }, { status: 201 }));
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Create project" })).toBeEnabled();
    });
  });
});
