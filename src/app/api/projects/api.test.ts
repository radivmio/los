import { beforeEach, describe, expect, it, vi } from "vitest";
import type { PeopleRepository } from "@/lib/data/people-repository";
import type { ProjectRepository } from "@/lib/data/projects-repository";
import type { TaskRepository } from "@/lib/data/tasks-repository";
import type { Person } from "@/lib/domain/person";
import type { Task } from "@/lib/domain/task";
import { createInMemoryPeopleRepository } from "@/test/support/in-memory-people-repository";
import { createInMemoryProjectRepository } from "@/test/support/in-memory-project-repository";
import { createInMemoryTaskRepository } from "@/test/support/in-memory-task-repository";
import { GET as listProjectsRoute, POST as createProjectRoute } from "./route";
import {
  DELETE as deleteProjectRoute,
  GET as getProjectRoute,
  PATCH as updateProjectRoute,
} from "./[id]/route";
import { POST as addRoleRoute } from "./[id]/roles/route";
import { DELETE as removeRoleRoute, PATCH as updateRoleRoute } from "./[id]/roles/[roleId]/route";
import { POST as addTaskRoute } from "./[id]/tasks/route";
import { DELETE as removeTaskRoute, PATCH as updateTaskRoute } from "./[id]/tasks/[taskId]/route";

const mocks = vi.hoisted(() => ({
  projects: null as ProjectRepository | null,
  people: null as PeopleRepository | null,
  tasks: null as TaskRepository | null,
}));

vi.mock("@/lib/data/projects-store", () => ({
  getProjectRepository: () => {
    if (mocks.projects === null) {
      throw new Error("Test project repository was not initialised.");
    }
    return mocks.projects;
  },
}));

vi.mock("@/lib/data/people-store", () => ({
  getPeopleRepository: () => {
    if (mocks.people === null) {
      throw new Error("Test people repository was not initialised.");
    }
    return mocks.people;
  },
}));

vi.mock("@/lib/data/tasks-store", () => ({
  getTaskRepository: () => {
    if (mocks.tasks === null) {
      throw new Error("Test task repository was not initialised.");
    }
    return mocks.tasks;
  },
}));

function makePerson(id: string, name: string): Person {
  return {
    id,
    name,
    role: "Team",
    createdAt: "2026-12-01T09:00:00.000Z",
    updatedAt: "2026-12-01T09:00:00.000Z",
    evaluation: null,
  };
}

function makeInboxTask(overrides: Partial<Task> = {}): Task {
  return {
    id: "inbox1",
    title: "Old title",
    tags: ["admin"],
    timeMinutes: 30,
    energy: "medium",
    dueDate: "2026-12-19",
    status: "open",
    completedAt: null,
    createdAt: "2026-12-10T08:00:00.000Z",
    updatedAt: "2026-12-10T08:00:00.000Z",
    ...overrides,
  };
}

beforeEach(() => {
  mocks.projects = createInMemoryProjectRepository();
  mocks.people = createInMemoryPeopleRepository([
    makePerson("p1", "Maya Okafor"),
    makePerson("p2", "Noah Silva"),
  ]);
  mocks.tasks = createInMemoryTaskRepository();
});

function jsonRequest(method: string, body?: unknown): Request {
  return new Request("http://localhost/api/projects", {
    method,
    headers: { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

function rawRequest(method: string, body: string): Request {
  return new Request("http://localhost/api/projects", {
    method,
    headers: { "content-type": "application/json" },
    body,
  });
}

function context(id: string) {
  return { params: Promise.resolve({ id }) };
}

function roleContext(id: string, roleId: string) {
  return { params: Promise.resolve({ id, roleId }) };
}

function taskContext(id: string, taskId: string) {
  return { params: Promise.resolve({ id, taskId }) };
}

function validProject() {
  return {
    name: "Website relaunch",
    description: "New marketing site",
    status: "active",
    startDate: "2026-12-01",
    dueDate: "2026-12-31",
  };
}

function validTask() {
  return {
    title: "Draft plan",
    tags: ["launch", "content"],
    timeMinutes: 45,
    energy: "high",
    dueDate: "2026-12-20",
  };
}

async function createSeededProject() {
  const response = await createProjectRoute(jsonRequest("POST", validProject()));
  const { project } = await response.json();
  return project;
}

describe("projects API", () => {
  it("lists an empty project list", async () => {
    const response = await listProjectsRoute();
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ projects: [] });
  });

  it("creates a project and returns it in the list", async () => {
    const created = await createProjectRoute(
      jsonRequest("POST", { ...validProject(), name: "  Website relaunch " }),
    );
    expect(created.status).toBe(201);
    const { project } = await created.json();
    expect(project).toMatchObject({
      name: "Website relaunch",
      description: "New marketing site",
      status: "active",
      startDate: "2026-12-01",
      dueDate: "2026-12-31",
      roles: [],
      tasks: [],
    });
    expect(project.id).toMatch(/^[0-9a-f-]{36}$/);

    const list = await listProjectsRoute();
    await expect(list.json()).resolves.toEqual({ projects: [project] });
  });

  it("reads, updates, and deletes a project", async () => {
    const project = await createSeededProject();

    const read = await getProjectRoute(jsonRequest("GET"), context(project.id));
    expect(read.status).toBe(200);
    await expect(read.json()).resolves.toEqual({ project });

    const patched = await updateProjectRoute(
      jsonRequest("PATCH", { ...validProject(), name: "Relaunch v2", status: "paused" }),
      context(project.id),
    );
    expect(patched.status).toBe(200);
    const { project: updated } = await patched.json();
    expect(updated).toMatchObject({
      id: project.id,
      name: "Relaunch v2",
      status: "paused",
      createdAt: project.createdAt,
    });

    const removed = await deleteProjectRoute(jsonRequest("DELETE"), context(project.id));
    expect(removed.status).toBe(204);

    const after = await getProjectRoute(jsonRequest("GET"), context(project.id));
    expect(after.status).toBe(404);
    expect((await after.json()).error.code).toBe("NOT_FOUND");
  });

  it("rejects invalid projects with field errors", async () => {
    const response = await createProjectRoute(
      jsonRequest("POST", {
        name: "",
        status: "archived",
        startDate: "",
        dueDate: "2026-13-40",
      }),
    );
    expect(response.status).toBe(400);
    const body = await response.json();
    expect(body.error.code).toBe("VALIDATION_ERROR");
    expect(body.error.fields).toMatchObject({
      name: "Name is required.",
      status: "Status must be active, paused, or completed.",
      startDate: "Start date is required.",
      dueDate: expect.stringMatching(/YYYY-MM-DD/),
    });
  });

  it("rejects due dates before the start date", async () => {
    const response = await createProjectRoute(
      jsonRequest("POST", {
        ...validProject(),
        startDate: "2026-12-10",
        dueDate: "2026-12-09",
      }),
    );
    expect(response.status).toBe(400);
    expect((await response.json()).error.fields.dueDate).toMatch(/on or after/);
  });

  it("rejects malformed JSON bodies across routes", async () => {
    const project = await createSeededProject();
    const results = [
      await createProjectRoute(rawRequest("POST", "{ nope")),
      await updateProjectRoute(rawRequest("PATCH", "{ nope"), context(project.id)),
      await addRoleRoute(rawRequest("POST", "{ nope"), context(project.id)),
      await updateRoleRoute(rawRequest("PATCH", "nope"), roleContext(project.id, "r1")),
      await addTaskRoute(rawRequest("POST", "nope"), context(project.id)),
      await updateTaskRoute(rawRequest("PATCH", "nope"), taskContext(project.id, "t1")),
    ];
    for (const response of results) {
      expect(response.status).toBe(400);
      expect((await response.json()).error.code).toBe("INVALID_JSON");
    }
  });

  it("returns 404 for unknown project ids on every project route", async () => {
    const results = [
      await getProjectRoute(jsonRequest("GET"), context("missing")),
      await updateProjectRoute(jsonRequest("PATCH", validProject()), context("missing")),
      await deleteProjectRoute(jsonRequest("DELETE"), context("missing")),
      await addRoleRoute(jsonRequest("POST", { title: "Lead" }), context("missing")),
      await updateRoleRoute(
        jsonRequest("PATCH", { title: "Lead" }),
        roleContext("missing", "r1"),
      ),
      await removeRoleRoute(jsonRequest("DELETE"), roleContext("missing", "r1")),
      await addTaskRoute(jsonRequest("POST", validTask()), context("missing")),
      await updateTaskRoute(
        jsonRequest("PATCH", validTask()),
        taskContext("missing", "t1"),
      ),
      await removeTaskRoute(jsonRequest("DELETE"), taskContext("missing", "t1")),
    ];
    for (const response of results) {
      expect(response.status).toBe(404);
      expect((await response.json()).error.code).toBe("NOT_FOUND");
    }
  });

  it("adds, updates, validates, and removes roles", async () => {
    const project = await createSeededProject();

    const added = await addRoleRoute(
      jsonRequest("POST", {
        title: "  Project lead ",
        notes: " Runs the plan ",
        personIds: ["p1", "p2"],
      }),
      context(project.id),
    );
    expect(added.status).toBe(201);
    const { project: withRole } = await added.json();
    expect(withRole.roles).toEqual([
      expect.objectContaining({
        title: "Project lead",
        notes: "Runs the plan",
        personId: "p1",
        personIds: ["p1", "p2"],
      }),
    ]);
    const roleId = withRole.roles[0].id;

    const duplicate = await addRoleRoute(
      jsonRequest("POST", { title: "project LEAD" }),
      context(project.id),
    );
    expect(duplicate.status).toBe(400);
    expect((await duplicate.json()).error.fields.title).toMatch(/already exists/);

    const unknownPerson = await addRoleRoute(
      jsonRequest("POST", { title: "Designer", personIds: ["p1", "missing"] }),
      context(project.id),
    );
    expect(unknownPerson.status).toBe(400);
    expect((await unknownPerson.json()).error.fields.personIds).toMatch(/Choose people/);

    const updated = await updateRoleRoute(
      jsonRequest("PATCH", {
        title: "Lead",
        notes: "Updated",
        personIds: ["p2", "p1"],
      }),
      roleContext(project.id, roleId),
    );
    expect(updated.status).toBe(200);
    const { project: withUpdatedRole } = await updated.json();
    expect(withUpdatedRole.roles[0]).toMatchObject({
      id: roleId,
      title: "Lead",
      notes: "Updated",
      personId: "p2",
      personIds: ["p2", "p1"],
    });

    const removed = await removeRoleRoute(
      jsonRequest("DELETE"),
      roleContext(project.id, roleId),
    );
    expect(removed.status).toBe(200);
    await expect(removed.json()).resolves.toMatchObject({ project: { roles: [] } });

    const after = await removeRoleRoute(
      jsonRequest("DELETE"),
      roleContext(project.id, roleId),
    );
    expect(after.status).toBe(404);
  });

  it("accepts legacy single-person role payloads and mirrors personIds", async () => {
    const project = await createSeededProject();
    const added = await addRoleRoute(
      jsonRequest("POST", { title: "Lead", personId: "p1" }),
      context(project.id),
    );
    expect(added.status).toBe(201);
    const { project: withRole } = await added.json();
    expect(withRole.roles[0]).toMatchObject({
      title: "Lead",
      personId: "p1",
      personIds: ["p1"],
    });
    const roleId = withRole.roles[0].id;

    const updated = await updateRoleRoute(
      jsonRequest("PATCH", { title: "Lead", personId: "p2" }),
      roleContext(project.id, roleId),
    );
    expect(updated.status).toBe(200);
    const { project: withUpdatedRole } = await updated.json();
    expect(withUpdatedRole.roles[0]).toMatchObject({
      personId: "p2",
      personIds: ["p2"],
    });
  });

  it("adds, updates, completes, reopens, and removes tasks", async () => {
    const project = await createSeededProject();
    const roleAdded = await addRoleRoute(
      jsonRequest("POST", { title: "Lead", personId: "p1" }),
      context(project.id),
    );
    const { project: withRole } = await roleAdded.json();
    const roleId = withRole.roles[0].id;

    const added = await addTaskRoute(
      jsonRequest("POST", {
        ...validTask(),
        title: "  Draft plan ",
        roleId,
        assigneeId: "p1",
      }),
      context(project.id),
    );
    expect(added.status).toBe(201);
    const { project: withTask } = await added.json();
    expect(withTask.tasks).toEqual([
      expect.objectContaining({
        title: "Draft plan",
        tags: ["launch", "content"],
        timeMinutes: 45,
        energy: "high",
        dueDate: "2026-12-20",
        status: "open",
        completedAt: null,
        roleId,
        assigneeId: "p1",
      }),
    ]);
    const taskId = withTask.tasks[0].id;

    const done = await updateTaskRoute(
      jsonRequest("PATCH", { ...validTask(), status: "done", roleId, assigneeId: "p1" }),
      taskContext(project.id, taskId),
    );
    expect(done.status).toBe(200);
    const { project: withDone } = await done.json();
    expect(withDone.tasks[0].status).toBe("done");
    expect(typeof withDone.tasks[0].completedAt).toBe("string");

    const reopened = await updateTaskRoute(
      jsonRequest("PATCH", { ...validTask(), status: "open" }),
      taskContext(project.id, taskId),
    );
    const { project: withReopened } = await reopened.json();
    expect(withReopened.tasks[0]).toMatchObject({
      status: "open",
      completedAt: null,
      roleId: null,
      assigneeId: null,
    });

    const removed = await removeTaskRoute(
      jsonRequest("DELETE"),
      taskContext(project.id, taskId),
    );
    expect(removed.status).toBe(200);
    await expect(removed.json()).resolves.toMatchObject({ project: { tasks: [] } });

    const after = await removeTaskRoute(
      jsonRequest("DELETE"),
      taskContext(project.id, taskId),
    );
    expect(after.status).toBe(404);
  });

  it("moves an inbox task onto a project and removes it from the inbox", async () => {
    const project = await createSeededProject();
    const roleAdded = await addRoleRoute(
      jsonRequest("POST", { title: "Lead", personId: "p1" }),
      context(project.id),
    );
    const { project: withRole } = await roleAdded.json();
    const roleId = withRole.roles[0].id;
    await mocks.tasks!.insert(makeInboxTask());

    const moved = await addTaskRoute(
      jsonRequest("POST", {
        ...validTask(),
        roleId,
        assigneeId: "p1",
        fromTaskId: "inbox1",
      }),
      context(project.id),
    );
    expect(moved.status).toBe(201);
    const { project: withMovedTask } = await moved.json();
    expect(withMovedTask.tasks).toEqual([
      expect.objectContaining({
        id: "inbox1",
        title: "Draft plan",
        roleId,
        assigneeId: "p1",
        createdAt: "2026-12-10T08:00:00.000Z",
      }),
    ]);
    await expect(mocks.tasks!.get("inbox1")).resolves.toBeNull();

    const duplicate = await addTaskRoute(
      jsonRequest("POST", { ...validTask(), fromTaskId: "inbox1" }),
      context(project.id),
    );
    expect(duplicate.status).toBe(400);
    expect((await duplicate.json()).error.fields.fromTaskId).toMatch(
      /already on the project/,
    );
  });

  it("moves an inbox task with multiple people and their project roles", async () => {
    const project = await createSeededProject();
    const leadAdded = await addRoleRoute(
      jsonRequest("POST", { title: "Lead", personId: "p1" }),
      context(project.id),
    );
    const { project: withLead } = await leadAdded.json();
    const leadId = withLead.roles[0].id;
    const engineerAdded = await addRoleRoute(
      jsonRequest("POST", { title: "Engineer", personId: "p2" }),
      context(project.id),
    );
    const { project: withEngineer } = await engineerAdded.json();
    const engineerId = withEngineer.roles[1].id;
    await mocks.tasks!.insert(makeInboxTask());

    const moved = await addTaskRoute(
      jsonRequest("POST", {
        ...validTask(),
        assignees: [
          { personId: "p1", roleId: leadId },
          { personId: "p2", roleId: engineerId },
        ],
        fromTaskId: "inbox1",
      }),
      context(project.id),
    );
    expect(moved.status).toBe(201);
    const { project: withMovedTask } = await moved.json();
    expect(withMovedTask.tasks[0]).toMatchObject({
      id: "inbox1",
      roleId: leadId,
      assigneeId: "p1",
      extraAssignments: [{ personId: "p2", roleId: engineerId }],
      createdAt: "2026-12-10T08:00:00.000Z",
    });
    await expect(mocks.tasks!.get("inbox1")).resolves.toBeNull();

    const preserved = await updateTaskRoute(
      jsonRequest("PATCH", { ...validTask(), status: "done", roleId: leadId, assigneeId: "p1" }),
      taskContext(project.id, "inbox1"),
    );
    const { project: withPreservedExtras } = await preserved.json();
    expect(withPreservedExtras.tasks[0]).toMatchObject({
      status: "done",
      extraAssignments: [{ personId: "p2", roleId: engineerId }],
    });

    const invalidExtras = await addTaskRoute(
      jsonRequest("POST", {
        ...validTask(),
        roleId: leadId,
        assigneeId: "p1",
        extraAssignments: [{ personId: "missing", roleId: "missing" }],
      }),
      context(project.id),
    );
    expect(invalidExtras.status).toBe(400);
    expect((await invalidExtras.json()).error.fields.assignees).toMatch(/Choose roles/);
  });

  it("rejects missing or malformed source tasks when moving from the inbox", async () => {
    const project = await createSeededProject();

    const missing = await addTaskRoute(
      jsonRequest("POST", { ...validTask(), fromTaskId: "missing" }),
      context(project.id),
    );
    expect(missing.status).toBe(404);
    expect((await missing.json()).error.message).toBe("Task not found.");

    const malformed = await addTaskRoute(
      jsonRequest("POST", { ...validTask(), fromTaskId: "   " }),
      context(project.id),
    );
    expect(malformed.status).toBe(400);
    expect((await malformed.json()).error.fields.fromTaskId).toMatch(/must be text/);
  });

  it("rejects invalid task fields and references outside this project and People", async () => {
    const project = await createSeededProject();
    const invalidFields = await addTaskRoute(
      jsonRequest("POST", {
        title: "",
        tags: "",
        timeMinutes: 0,
        energy: "max",
        dueDate: "",
      }),
      context(project.id),
    );
    expect(invalidFields.status).toBe(400);
    const fields = (await invalidFields.json()).error.fields;
    expect(fields).toMatchObject({
      title: "Title is required.",
      tags: "Add at least one tag.",
      energy: "Energy needed must be low, medium, or high.",
      dueDate: "Due date is required.",
    });
    expect(fields.timeMinutes).toMatch(/whole number/);

    const badReferences = await addTaskRoute(
      jsonRequest("POST", { ...validTask(), roleId: "foreign", assigneeId: "missing" }),
      context(project.id),
    );
    expect(badReferences.status).toBe(400);
    expect((await badReferences.json()).error.fields).toMatchObject({
      roleId: "Choose a role from this project.",
      assigneeId: "Choose a person from People.",
    });
  });

  it("returns a 500 envelope when storage fails unexpectedly", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.spyOn(mocks.projects!, "list").mockRejectedValueOnce(new Error("Firestore unavailable"));

    const response = await listProjectsRoute();
    expect(response.status).toBe(500);
    expect((await response.json()).error.code).toBe("INTERNAL_ERROR");
    expect(errorSpy).toHaveBeenCalled();
  });
});
