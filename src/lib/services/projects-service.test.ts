import { beforeEach, describe, expect, it } from "vitest";
import type { PeopleRepository } from "../data/people-repository";
import type { ProjectRepository } from "../data/projects-repository";
import { NotFoundError, ValidationError } from "../domain/errors";
import type { Person } from "../domain/person";
import type { Project } from "../domain/project";
import { createInMemoryPeopleRepository } from "../../test/support/in-memory-people-repository";
import { createInMemoryProjectRepository } from "../../test/support/in-memory-project-repository";
import { createInMemoryTaskRepository } from "../../test/support/in-memory-task-repository";
import * as projects from "./projects-service";

let repository: ProjectRepository;
let people: PeopleRepository;

const NOW = new Date("2026-12-18T10:00:00.000Z");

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

const validProject = {
  name: "Website relaunch",
  description: "New marketing site",
  status: "active",
  startDate: "2026-12-01",
  dueDate: "2026-12-31",
};

const validTask = {
  title: "Draft plan",
  tags: "launch, content",
  timeMinutes: 45,
  energy: "high",
  dueDate: "2026-12-20",
};

async function seedProject(): Promise<Project> {
  return projects.createProject(validProject, NOW, repository);
}

async function fieldError(work: Promise<unknown>, field: string, pattern?: RegExp) {
  try {
    await work;
    throw new Error("Expected a ValidationError");
  } catch (error) {
    expect(error).toBeInstanceOf(ValidationError);
    const message = (error as ValidationError).fields[field];
    expect(message).toBeDefined();
    if (pattern) {
      expect(message).toMatch(pattern);
    }
  }
}

beforeEach(() => {
  repository = createInMemoryProjectRepository();
  people = createInMemoryPeopleRepository([
    makePerson("p1", "Maya Okafor", "Designer"),
    makePerson("p2", "Noah Silva", "Engineer"),
  ]);
});

describe("projects service", () => {
  it("creates, lists, finds, updates, and deletes projects", async () => {
    const created = await seedProject();
    expect(created.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(created).toMatchObject({
      name: "Website relaunch",
      description: "New marketing site",
      status: "active",
      startDate: "2026-12-01",
      dueDate: "2026-12-31",
      roles: [],
      tasks: [],
      createdAt: "2026-12-18T10:00:00.000Z",
      updatedAt: "2026-12-18T10:00:00.000Z",
    });

    await expect(projects.listProjects(repository)).resolves.toEqual([created]);
    await expect(projects.findProject(created.id, repository)).resolves.toEqual(created);
    await expect(projects.findProject("missing", repository)).resolves.toBeNull();
    await expect(projects.getProject("missing", repository)).rejects.toBeInstanceOf(
      NotFoundError,
    );

    const updated = await projects.updateProject(
      created.id,
      { ...validProject, name: "Relaunch v2", status: "paused" },
      new Date("2026-12-18T11:00:00.000Z"),
      repository,
    );
    expect(updated).toMatchObject({
      name: "Relaunch v2",
      status: "paused",
      createdAt: created.createdAt,
      updatedAt: "2026-12-18T11:00:00.000Z",
    });

    await projects.deleteProject(created.id, repository);
    await expect(projects.listProjects(repository)).resolves.toEqual([]);
    await expect(projects.deleteProject(created.id, repository)).rejects.toBeInstanceOf(
      NotFoundError,
    );
    await expect(
      projects.updateProject("missing", validProject, NOW, repository),
    ).rejects.toBeInstanceOf(NotFoundError);
  });

  it("sorts the project list with active projects first", async () => {
    await projects.createProject(
      { ...validProject, name: "Done", status: "completed" },
      NOW,
      repository,
    );
    await projects.createProject(
      { ...validProject, name: "Paused", status: "paused" },
      NOW,
      repository,
    );
    await projects.createProject(
      { ...validProject, name: "Active", dueDate: "2026-12-15" },
      NOW,
      repository,
    );
    const listed = await projects.listProjects(repository);
    expect(listed.map((project) => project.name)).toEqual(["Active", "Paused", "Done"]);
  });

  it("rejects invalid projects without writing", async () => {
    await expect(
      projects.createProject({ name: "" }, NOW, repository),
    ).rejects.toBeInstanceOf(ValidationError);
    await expect(projects.listProjects(repository)).resolves.toEqual([]);
  });

  it("adds roles with many people, keeps legacy personId, rejects duplicate titles, and validates people", async () => {
    const project = await seedProject();
    const withRole = await projects.addProjectRole(
      project.id,
      { title: "Project lead", notes: "Runs the plan", personIds: ["p1", "p2"] },
      NOW,
      repository,
      people,
    );
    expect(withRole.roles).toEqual([
      {
        id: expect.stringMatching(/^[0-9a-f-]{36}$/),
        title: "Project lead",
        notes: "Runs the plan",
        personId: "p1",
        personIds: ["p1", "p2"],
      },
    ]);

    const legacy = await projects.addProjectRole(
      project.id,
      { title: "Engineer", personId: "p2" },
      NOW,
      repository,
      people,
    );
    expect(legacy.roles[1]).toMatchObject({
      title: "Engineer",
      personId: "p2",
      personIds: ["p2"],
    });

    await fieldError(
      projects.addProjectRole(project.id, { title: "  project LEAD " }, NOW, repository, people),
      "title",
      /already exists/,
    );
    await fieldError(
      projects.addProjectRole(
        project.id,
        { title: "Designer", personIds: ["p1", "missing"] },
        NOW,
        repository,
        people,
      ),
      "personIds",
      /Choose people from People/,
    );
    await fieldError(
      projects.addProjectRole(project.id, { title: "Designer", personId: "missing" }, NOW, repository, people),
      "personIds",
      /Choose people from People/,
    );
    await expect(
      projects.addProjectRole("missing", { title: "Lead" }, NOW, repository, people),
    ).rejects.toBeInstanceOf(NotFoundError);
  });

  it("updates roles, keeping titles unique across other roles", async () => {
    const project = await seedProject();
    const withLead = await projects.addProjectRole(
      project.id,
      { title: "Lead", personId: "p1" },
      NOW,
      repository,
      people,
    );
    const withDesigner = await projects.addProjectRole(
      project.id,
      { title: "Designer", notes: "Visuals" },
      NOW,
      repository,
      people,
    );
    const designerId = withDesigner.roles.find((role) => role.title === "Designer")!.id;

    const renamed = await projects.updateProjectRole(
      project.id,
      designerId,
      {
        title: "Product designer",
        notes: "Visuals and flows",
        personIds: ["p2", "p1"],
      },
      NOW,
      repository,
      people,
    );
    expect(renamed.roles.map((role) => role.title)).toEqual(["Lead", "Product designer"]);
    expect(renamed.roles[1]).toMatchObject({
      id: designerId,
      title: "Product designer",
      notes: "Visuals and flows",
      personId: "p2",
      personIds: ["p2", "p1"],
    });
    expect(withLead.roles).toHaveLength(1);

    await fieldError(
      projects.updateProjectRole(
        project.id,
        designerId,
        { title: "lead" },
        NOW,
        repository,
        people,
      ),
      "title",
      /already exists/,
    );
    await fieldError(
      projects.updateProjectRole(
        project.id,
        designerId,
        { title: "Product designer", personIds: ["p2", "missing"] },
        NOW,
        repository,
        people,
      ),
      "personIds",
      /Choose people from People/,
    );

    const legacyCleared = await projects.updateProjectRole(
      project.id,
      designerId,
      { title: "Product designer", notes: "Visuals and flows", personId: "p2" },
      NOW,
      repository,
      people,
    );
    expect(legacyCleared.roles[1]).toMatchObject({
      personId: "p2",
      personIds: ["p2"],
    });
    await expect(
      projects.updateProjectRole(
        project.id,
        "missing",
        { title: "Any" },
        NOW,
        repository,
        people,
      ),
    ).rejects.toBeInstanceOf(NotFoundError);
  });

  it("removes roles and clears task links while keeping assignees", async () => {
    const project = await seedProject();
    let current = await projects.addProjectRole(
      project.id,
      { title: "Lead", personId: "p1" },
      NOW,
      repository,
      people,
    );
    const roleId = current.roles[0].id;
    current = await projects.addProjectTask(
      project.id,
      { ...validTask, roleId, assigneeId: "p1" },
      NOW,
      repository,
      people,
    );
    expect(current.tasks[0]).toMatchObject({ roleId, assigneeId: "p1" });

    const removed = await projects.removeProjectRole(project.id, roleId, NOW, repository);
    expect(removed.roles).toEqual([]);
    expect(removed.tasks[0]).toMatchObject({ roleId: null, assigneeId: "p1" });
    await expect(
      projects.removeProjectRole(project.id, roleId, NOW, repository),
    ).rejects.toBeInstanceOf(NotFoundError);
  });

  it("adds, updates, completes, reopens, and removes tasks", async () => {
    const project = await seedProject();
    const withTask = await projects.addProjectTask(project.id, validTask, NOW, repository, people);
    expect(withTask.tasks).toHaveLength(1);
    expect(withTask.tasks[0]).toMatchObject({
      title: "Draft plan",
      tags: ["launch", "content"],
      timeMinutes: 45,
      energy: "high",
      dueDate: "2026-12-20",
      status: "open",
      completedAt: null,
      roleId: null,
      assigneeId: null,
    });
    const taskId = withTask.tasks[0].id;

    const later = new Date("2026-12-18T12:00:00.000Z");
    const done = await projects.updateProjectTask(
      project.id,
      taskId,
      { ...validTask, status: "done" },
      later,
      repository,
      people,
    );
    expect(done.tasks[0]).toMatchObject({
      status: "done",
      completedAt: "2026-12-18T12:00:00.000Z",
    });

    const laterAgain = new Date("2026-12-18T13:00:00.000Z");
    const stillDone = await projects.updateProjectTask(
      project.id,
      taskId,
      { ...validTask, status: "done" },
      laterAgain,
      repository,
      people,
    );
    expect(stillDone.tasks[0].completedAt).toBe("2026-12-18T12:00:00.000Z");

    const reopened = await projects.updateProjectTask(
      project.id,
      taskId,
      { ...validTask, status: "open" },
      laterAgain,
      repository,
      people,
    );
    expect(reopened.tasks[0]).toMatchObject({ status: "open", completedAt: null });

    const removed = await projects.removeProjectTask(project.id, taskId, laterAgain, repository);
    expect(removed.tasks).toEqual([]);
    await expect(
      projects.removeProjectTask(project.id, taskId, laterAgain, repository),
    ).rejects.toBeInstanceOf(NotFoundError);
  });

  it("moves an inbox task onto a project and removes it from the inbox", async () => {
    const project = await seedProject();
    const withRole = await projects.addProjectRole(
      project.id,
      { title: "Lead", personId: "p1" },
      NOW,
      repository,
      people,
    );
    const roleId = withRole.roles[0].id;
    const inbox = createInMemoryTaskRepository([
      {
        id: "t1",
        title: "Old title",
        tags: ["admin"],
        timeMinutes: 30,
        energy: "medium",
        dueDate: "2026-12-19",
        status: "open",
        completedAt: null,
        createdAt: "2026-12-10T08:00:00.000Z",
        updatedAt: "2026-12-10T08:00:00.000Z",
      },
    ]);

    const moved = await projects.addProjectTask(
      project.id,
      {
        title: "Draft plan",
        tags: ["launch", "content"],
        timeMinutes: 45,
        energy: "high",
        dueDate: "2026-12-20",
        roleId,
        assigneeId: "p1",
        fromTaskId: "t1",
      },
      new Date("2026-12-18T12:00:00.000Z"),
      repository,
      people,
      inbox,
    );

    expect(moved.tasks).toEqual([
      {
        id: "t1",
        title: "Draft plan",
        tags: ["launch", "content"],
        timeMinutes: 45,
        energy: "high",
        dueDate: "2026-12-20",
        status: "open",
        completedAt: null,
        roleId,
        assigneeId: "p1",
        createdAt: "2026-12-10T08:00:00.000Z",
        updatedAt: "2026-12-18T12:00:00.000Z",
      },
    ]);
    await expect(inbox.get("t1")).resolves.toBeNull();
    await expect(inbox.list()).resolves.toEqual([]);
  });

  it("keeps a moved task's completion timestamp when it was already done", async () => {
    const project = await seedProject();
    const inbox = createInMemoryTaskRepository([
      {
        id: "t1",
        title: "Done thing",
        tags: ["x"],
        timeMinutes: 15,
        energy: "low",
        dueDate: "2026-12-18",
        status: "done",
        completedAt: "2026-12-17T09:00:00.000Z",
        createdAt: "2026-12-01T08:00:00.000Z",
        updatedAt: "2026-12-17T09:00:00.000Z",
      },
    ]);

    const moved = await projects.addProjectTask(
      project.id,
      { ...validTask, status: "done", fromTaskId: "t1" },
      NOW,
      repository,
      people,
      inbox,
    );

    expect(moved.tasks[0]).toMatchObject({
      id: "t1",
      status: "done",
      completedAt: "2026-12-17T09:00:00.000Z",
      createdAt: "2026-12-01T08:00:00.000Z",
    });
    await expect(inbox.get("t1")).resolves.toBeNull();
  });

  it("rejects moving missing, malformed, or already-moved inbox tasks", async () => {
    const project = await seedProject();
    const inbox = createInMemoryTaskRepository([
      {
        id: "t1",
        title: "Move me",
        tags: ["admin"],
        timeMinutes: 30,
        energy: "medium",
        dueDate: "2026-12-19",
        status: "open",
        completedAt: null,
        createdAt: "2026-12-10T08:00:00.000Z",
        updatedAt: "2026-12-10T08:00:00.000Z",
      },
    ]);

    await fieldError(
      projects.addProjectTask(
        project.id,
        { ...validTask, fromTaskId: 42 },
        NOW,
        repository,
        people,
        inbox,
      ),
      "fromTaskId",
      /must be text/,
    );
    await fieldError(
      projects.addProjectTask(
        project.id,
        { ...validTask, fromTaskId: "   " },
        NOW,
        repository,
        people,
        inbox,
      ),
      "fromTaskId",
      /must be text/,
    );
    await expect(
      projects.addProjectTask(
        project.id,
        { ...validTask, fromTaskId: "missing" },
        NOW,
        repository,
        people,
        inbox,
      ),
    ).rejects.toThrow("Task not found.");
    await expect(
      projects.addProjectTask(
        project.id,
        { ...validTask, fromTaskId: "missing" },
        NOW,
        repository,
        people,
        inbox,
      ),
    ).rejects.toBeInstanceOf(NotFoundError);

    await projects.addProjectTask(
      project.id,
      { ...validTask, fromTaskId: "t1" },
      NOW,
      repository,
      people,
      inbox,
    );
    await fieldError(
      projects.addProjectTask(
        project.id,
        { ...validTask, fromTaskId: "t1" },
        NOW,
        repository,
        people,
        inbox,
      ),
      "fromTaskId",
      /already on the project/,
    );
  });

  it("adds and updates multi-person task assignments and preserves extras when omitted", async () => {
    const project = await seedProject();
    let current = await projects.addProjectRole(
      project.id,
      { title: "Lead", personId: "p1" },
      NOW,
      repository,
      people,
    );
    current = await projects.addProjectRole(
      project.id,
      { title: "Engineer", personId: "p2" },
      NOW,
      repository,
      people,
    );
    const [lead, engineer] = current.roles;

    current = await projects.addProjectTask(
      project.id,
      {
        ...validTask,
        assignees: [
          { personId: "p1", roleId: lead.id },
          { personId: "p2", roleId: engineer.id },
        ],
      },
      NOW,
      repository,
      people,
    );
    const taskId = current.tasks[0].id;
    expect(current.tasks[0]).toMatchObject({
      roleId: lead.id,
      assigneeId: "p1",
      extraAssignments: [{ personId: "p2", roleId: engineer.id }],
    });

    const legacy = await projects.updateProjectTask(
      project.id,
      taskId,
      { ...validTask, roleId: lead.id, assigneeId: "p1" },
      NOW,
      repository,
      people,
    );
    expect(legacy.tasks[0]).toMatchObject({
      roleId: lead.id,
      assigneeId: "p1",
      extraAssignments: [{ personId: "p2", roleId: engineer.id }],
    });

    const cleared = await projects.updateProjectTask(
      project.id,
      taskId,
      { ...validTask, roleId: lead.id, assigneeId: "p1", extraAssignments: [] },
      NOW,
      repository,
      people,
    );
    expect(cleared.tasks[0]).not.toHaveProperty("extraAssignments");

    const swapped = await projects.updateProjectTask(
      project.id,
      taskId,
      {
        ...validTask,
        assignees: [
          { personId: "p2", roleId: engineer.id },
          { personId: "p1", roleId: lead.id },
        ],
      },
      NOW,
      repository,
      people,
    );
    expect(swapped.tasks[0]).toMatchObject({
      roleId: engineer.id,
      assigneeId: "p2",
      extraAssignments: [{ personId: "p1", roleId: lead.id }],
    });
  });

  it("validates extra roles and people before writing task assignments", async () => {
    const project = await seedProject();
    const withRole = await projects.addProjectRole(
      project.id,
      { title: "Lead", personId: "p1" },
      NOW,
      repository,
      people,
    );
    const roleId = withRole.roles[0].id;
    const other = await seedProject();
    const otherWithRole = await projects.addProjectRole(
      other.id,
      { title: "Lead", personId: "p1" },
      NOW,
      repository,
      people,
    );
    const foreignRoleId = otherWithRole.roles[0].id;

    await fieldError(
      projects.addProjectTask(
        project.id,
        {
          ...validTask,
          roleId,
          assigneeId: "p1",
          extraAssignments: [{ personId: "p2", roleId: foreignRoleId }],
        },
        NOW,
        repository,
        people,
      ),
      "assignees",
      /Choose roles from this project/,
    );
    await fieldError(
      projects.addProjectTask(
        project.id,
        {
          ...validTask,
          roleId,
          assigneeId: "p1",
          extraAssignments: [{ personId: "missing", roleId: null }],
        },
        NOW,
        repository,
        people,
      ),
      "assignees",
      /Choose people from People/,
    );
    await expect(projects.findProject(project.id, repository)).resolves.toMatchObject({
      tasks: [],
    });
  });

  it("clears removed roles from extra assignments and promotes the next assignment", async () => {
    const project = await seedProject();
    let current = await projects.addProjectRole(
      project.id,
      { title: "Lead", personId: "p1" },
      NOW,
      repository,
      people,
    );
    current = await projects.addProjectRole(
      project.id,
      { title: "Engineer", personId: "p2" },
      NOW,
      repository,
      people,
    );
    const [lead, engineer] = current.roles;

    current = await projects.addProjectTask(
      project.id,
      {
        ...validTask,
        assignees: [
          { personId: null, roleId: lead.id },
          { personId: "p2", roleId: engineer.id },
        ],
      },
      NOW,
      repository,
      people,
    );
    const taskId = current.tasks[0].id;
    expect(current.tasks[0]).toMatchObject({
      roleId: lead.id,
      assigneeId: null,
      extraAssignments: [{ personId: "p2", roleId: engineer.id }],
    });

    const removedLead = await projects.removeProjectRole(
      project.id,
      lead.id,
      NOW,
      repository,
    );
    expect(removedLead.tasks[0]).toMatchObject({
      id: taskId,
      roleId: engineer.id,
      assigneeId: "p2",
    });
    expect(removedLead.tasks[0]).not.toHaveProperty("extraAssignments");

    current = await projects.updateProjectTask(
      project.id,
      taskId,
      {
        ...validTask,
        assignees: [
          { personId: "p1", roleId: null },
          { personId: "p2", roleId: engineer.id },
        ],
      },
      NOW,
      repository,
      people,
    );
    const removedEngineer = await projects.removeProjectRole(
      project.id,
      engineer.id,
      NOW,
      repository,
    );
    expect(removedEngineer.tasks[0]).toMatchObject({
      roleId: null,
      assigneeId: "p1",
      extraAssignments: [{ personId: "p2", roleId: null }],
    });
  });

  it("validates task role and assignee against this project and People", async () => {
    const project = await seedProject();
    const other = await seedProject();
    const withRole = await projects.addProjectRole(
      other.id,
      { title: "Lead", personId: "p1" },
      NOW,
      repository,
      people,
    );
    const foreignRoleId = withRole.roles[0].id;

    await fieldError(
      projects.addProjectTask(
        project.id,
        { ...validTask, roleId: foreignRoleId },
        NOW,
        repository,
        people,
      ),
      "roleId",
      /Choose a role from this project/,
    );
    await fieldError(
      projects.addProjectTask(
        project.id,
        { ...validTask, assigneeId: "missing" },
        NOW,
        repository,
        people,
      ),
      "assigneeId",
      /Choose a person/,
    );
    await expect(
      projects.addProjectTask("missing", validTask, NOW, repository, people),
    ).rejects.toBeInstanceOf(NotFoundError);

    await projects.addProjectTask(
      project.id,
      { ...validTask, assigneeId: "p1" },
      NOW,
      repository,
      people,
    );
    await expect(
      projects.updateProjectTask(
        project.id,
        "missing",
        validTask,
        NOW,
        repository,
        people,
      ),
    ).rejects.toBeInstanceOf(NotFoundError);
  });
});
