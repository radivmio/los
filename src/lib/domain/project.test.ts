import { describe, expect, it } from "vitest";
import { ValidationError } from "./errors";
import {
  compareProjects,
  parseProjectDraft,
  parseProjectRoleDraft,
  parseProjectTaskDraft,
  projectPeopleCount,
  projectProgress,
  projectRolePersonIds,
  projectTaskAssignments,
  projectTaskEntries,
  type Project,
  type ProjectTask,
} from "./project";

function expectFieldError(run: () => unknown, field: string, pattern?: RegExp) {
  try {
    run();
    throw new Error("Expected a ValidationError to be thrown");
  } catch (error) {
    expect(error).toBeInstanceOf(ValidationError);
    const validationError = error as ValidationError;
    expect(validationError.fields[field]).toBeDefined();
    if (pattern) {
      expect(validationError.fields[field]).toMatch(pattern);
    }
  }
}

describe("parseProjectDraft", () => {
  it("trims text and defaults status to active", () => {
    expect(
      parseProjectDraft({
        name: "  Website relaunch ",
        description: "  New marketing site  ",
        startDate: "2026-12-18",
        dueDate: "2026-12-31",
      }),
    ).toEqual({
      name: "Website relaunch",
      description: "New marketing site",
      status: "active",
      startDate: "2026-12-18",
      dueDate: "2026-12-31",
    });
  });

  it("accepts every status and an empty description", () => {
    expect(
      parseProjectDraft({
        name: "Plan",
        status: "paused",
        startDate: "2026-12-18",
        dueDate: "2026-12-18",
      }),
    ).toMatchObject({ status: "paused", description: "" });
    expect(
      parseProjectDraft({
        name: "Done",
        status: "completed",
        startDate: "2026-12-01",
        dueDate: "2026-12-02",
      }).status,
    ).toBe("completed");
  });

  it("requires name, start date, and due date", () => {
    expectFieldError(() => parseProjectDraft({}), "name", /required/);
    expectFieldError(() => parseProjectDraft({}), "startDate", /required/);
    expectFieldError(() => parseProjectDraft({}), "dueDate", /required/);
  });

  it("rejects impossible dates, unknown status, and due before start", () => {
    expectFieldError(
      () =>
        parseProjectDraft({
          name: "Plan",
          startDate: "2026-02-30",
          dueDate: "2026-03-01",
        }),
      "startDate",
      /YYYY-MM-DD/,
    );
    expectFieldError(
      () =>
        parseProjectDraft({
          name: "Plan",
          status: "archived",
          startDate: "2026-12-01",
          dueDate: "2026-12-02",
        }),
      "status",
      /active, paused, or completed/,
    );
    expectFieldError(
      () =>
        parseProjectDraft({
          name: "Plan",
          startDate: "2026-12-10",
          dueDate: "2026-12-09",
        }),
      "dueDate",
      /on or after/,
    );
  });

  it("rejects overlong text", () => {
    expectFieldError(
      () =>
        parseProjectDraft({
          name: "x".repeat(101),
          startDate: "2026-12-01",
          dueDate: "2026-12-02",
        }),
      "name",
      /100/,
    );
    expectFieldError(
      () =>
        parseProjectDraft({
          name: "Plan",
          description: "x".repeat(1001),
          startDate: "2026-12-01",
          dueDate: "2026-12-02",
        }),
      "description",
      /1000/,
    );
  });
});

describe("parseProjectRoleDraft", () => {
  it("trims title and notes and defaults people to an empty list", () => {
    expect(
      parseProjectRoleDraft({ title: "  Project lead ", notes: " Runs the plan " }),
    ).toEqual({
      title: "Project lead",
      notes: "Runs the plan",
      personId: null,
      personIds: [],
    });
  });

  it("keeps a legacy person id and mirrors it into personIds", () => {
    expect(parseProjectRoleDraft({ title: "Designer", personId: "p1" })).toEqual({
      title: "Designer",
      notes: "",
      personId: "p1",
      personIds: ["p1"],
    });
    expect(
      parseProjectRoleDraft({ title: "Designer", personId: "  p1  " }),
    ).toMatchObject({ personId: "p1", personIds: ["p1"] });
  });

  it("accepts a personIds list, trims, dedupes, and prioritizes legacy personId", () => {
    expect(
      parseProjectRoleDraft({
        title: "Designer",
        personIds: [" p1 ", "p2", "p1"],
      }),
    ).toEqual({
      title: "Designer",
      notes: "",
      personId: "p1",
      personIds: ["p1", "p2"],
    });

    expect(
      parseProjectRoleDraft({
        title: "Designer",
        personId: "p2",
        personIds: ["p1", "p2", "p3"],
      }),
    ).toEqual({
      title: "Designer",
      notes: "",
      personId: "p2",
      personIds: ["p2", "p1", "p3"],
    });
  });

  it("rejects malformed people input and invalid titles", () => {
    expectFieldError(() => parseProjectRoleDraft({ title: "  " }), "title", /required/);
    expectFieldError(
      () => parseProjectRoleDraft({ title: "x".repeat(81) }),
      "title",
      /80/,
    );
    expectFieldError(
      () => parseProjectRoleDraft({ title: "Designer", personIds: "p1" }),
      "personIds",
      /must be a list/,
    );
    expectFieldError(
      () => parseProjectRoleDraft({ title: "Designer", personIds: ["p1", 42] }),
      "personIds",
      /Person id/,
    );
    expectFieldError(
      () => parseProjectRoleDraft({ title: "Designer", personIds: ["   "] }),
      "personIds",
      /Person id/,
    );
    expectFieldError(
      () => parseProjectRoleDraft({ title: "Designer", personIds: [""] }),
      "personIds",
      /Person id/,
    );
    expectFieldError(
      () => parseProjectRoleDraft({ title: "Designer", personId: 42 }),
      "personId",
      /Person id/,
    );
  });
});

describe("parseProjectTaskDraft", () => {
  const valid = {
    title: "Draft plan",
    tags: "launch, content",
    timeMinutes: 45,
    energy: "high",
    dueDate: "2026-12-20",
  };

  it("normalizes tags and defaults status open with no assignments", () => {
    expect(parseProjectTaskDraft(valid)).toEqual({
      title: "Draft plan",
      tags: ["launch", "content"],
      timeMinutes: 45,
      energy: "high",
      dueDate: "2026-12-20",
      status: "open",
      roleId: null,
      assigneeId: null,
    });
  });

  it("keeps role and assignee ids when given", () => {
    expect(
      parseProjectTaskDraft({
        ...valid,
        status: "done",
        roleId: "r1",
        assigneeId: "p1",
      }),
    ).toMatchObject({ status: "done", roleId: "r1", assigneeId: "p1" });
  });

  it("requires title, tags, time, energy, and due date", () => {
    expectFieldError(
      () => parseProjectTaskDraft({ ...valid, title: "" }),
      "title",
      /required/,
    );
    expectFieldError(
      () => parseProjectTaskDraft({ ...valid, tags: "" }),
      "tags",
      /at least one tag/,
    );
    expectFieldError(
      () => parseProjectTaskDraft({ ...valid, timeMinutes: 0 }),
      "timeMinutes",
      /whole number/,
    );
    expectFieldError(
      () => parseProjectTaskDraft({ ...valid, energy: "max" }),
      "energy",
      /low, medium, or high/,
    );
    expectFieldError(
      () => parseProjectTaskDraft({ ...valid, dueDate: "2026-13-01" }),
      "dueDate",
      /YYYY-MM-DD/,
    );
  });

  it("rejects fractional time, too many tags, and unknown status", () => {
    expectFieldError(
      () => parseProjectTaskDraft({ ...valid, timeMinutes: 12.5 }),
      "timeMinutes",
      /whole number/,
    );
    expectFieldError(
      () =>
        parseProjectTaskDraft({
          ...valid,
          tags: "a, b, c, d, e, f, g, h, i",
        }),
      "tags",
      /8/,
    );
    expectFieldError(
      () => parseProjectTaskDraft({ ...valid, status: "paused" }),
      "status",
      /open or done/,
    );
  });

  it("normalizes an assignees list into a primary assignment plus extras", () => {
    expect(
      parseProjectTaskDraft({
        ...valid,
        assignees: [
          { personId: "p1", roleId: "r1" },
          { personId: "p2", roleId: null },
          { personId: "p1", roleId: "r2" },
          { personId: null, roleId: null },
        ],
      }),
    ).toMatchObject({
      roleId: "r1",
      assigneeId: "p1",
      extraAssignments: [{ personId: "p2", roleId: null }],
    });

    expect(
      parseProjectTaskDraft({
        ...valid,
        assignees: [{ personId: "p1", roleId: "r1" }],
      }),
    ).toMatchObject({ roleId: "r1", assigneeId: "p1", extraAssignments: [] });

    expect(
      parseProjectTaskDraft({
        ...valid,
        assignees: [],
      }),
    ).toMatchObject({ roleId: null, assigneeId: null, extraAssignments: [] });
  });

  it("accepts legacy assignment fields with extraAssignments and can promote extras", () => {
    expect(
      parseProjectTaskDraft({
        ...valid,
        roleId: "r1",
        assigneeId: "p1",
        extraAssignments: [{ personId: "p2", roleId: "r2" }],
      }),
    ).toMatchObject({
      roleId: "r1",
      assigneeId: "p1",
      extraAssignments: [{ personId: "p2", roleId: "r2" }],
    });

    expect(
      parseProjectTaskDraft({
        ...valid,
        roleId: null,
        assigneeId: null,
        extraAssignments: [
          { personId: "p2", roleId: "r2" },
          { personId: "p3", roleId: null },
        ],
      }),
    ).toMatchObject({
      roleId: "r2",
      assigneeId: "p2",
      extraAssignments: [{ personId: "p3", roleId: null }],
    });

    expect(
      parseProjectTaskDraft({ ...valid, extraAssignments: [] }),
    ).toMatchObject({ roleId: null, assigneeId: null, extraAssignments: [] });
  });

  it("rejects malformed assignment lists and entries", () => {
    expectFieldError(
      () => parseProjectTaskDraft({ ...valid, assignees: "p1" }),
      "assignees",
      /must be a list/,
    );
    expectFieldError(
      () => parseProjectTaskDraft({ ...valid, assignees: ["p1"] }),
      "assignees",
      /object/,
    );
    expectFieldError(
      () =>
        parseProjectTaskDraft({
          ...valid,
          assignees: [{ personId: 7, roleId: null }],
        }),
      "assignees",
      /must be text/,
    );
    expectFieldError(
      () => parseProjectTaskDraft({ ...valid, extraAssignments: "nope" }),
      "extraAssignments",
      /must be a list/,
    );
  });
});

function makeTask(overrides: Partial<ProjectTask> = {}): ProjectTask {
  return {
    id: "t1",
    title: "Draft plan",
    tags: ["launch"],
    timeMinutes: 30,
    energy: "medium",
    dueDate: "2026-12-20",
    status: "open",
    completedAt: null,
    roleId: null,
    assigneeId: null,
    createdAt: "2026-12-17T09:00:00.000Z",
    updatedAt: "2026-12-17T09:00:00.000Z",
    ...overrides,
  };
}

function makeProject(overrides: Partial<Project> = {}): Project {
  return {
    id: "proj1",
    name: "Website relaunch",
    description: "",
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

describe("project helpers", () => {
  it("sorts active first, then soonest due date, then name", () => {
    const projects = [
      makeProject({ id: "done", name: "A", status: "completed", dueDate: "2026-12-01" }),
      makeProject({ id: "paused", name: "B", status: "paused", dueDate: "2026-12-02" }),
      makeProject({ id: "late", name: "Z", status: "active", dueDate: "2026-12-20" }),
      makeProject({ id: "early", name: "M", status: "active", dueDate: "2026-12-10" }),
      makeProject({ id: "tie-b", name: "Beta", status: "active", dueDate: "2026-12-10" }),
      makeProject({ id: "tie-a", name: "alpha", status: "active", dueDate: "2026-12-10" }),
    ];
    expect([...projects].sort(compareProjects).map((project) => project.id)).toEqual([
      "tie-a",
      "tie-b",
      "early",
      "late",
      "paused",
      "done",
    ]);
  });

  it("normalizes legacy and modern role people lists", () => {
    expect(projectRolePersonIds({ personId: "p1" })).toEqual(["p1"]);
    expect(projectRolePersonIds({ personId: "p1", personIds: ["p2", "p2", "p3"] })).toEqual([
      "p2",
      "p3",
    ]);
    expect(projectRolePersonIds({ personId: "p1", personIds: [] })).toEqual(["p1"]);
    expect(projectRolePersonIds({ personId: null })).toEqual([]);
  });

  it("counts distinct people holding roles or tasks, including shared roles", () => {
    const project = makeProject({
      roles: [
        { id: "r1", title: "Lead", notes: "", personId: "p1", personIds: ["p1", "p2"] },
        { id: "r2", title: "Designer", notes: "", personId: "p2", personIds: ["p2", "p3"] },
        { id: "r3", title: "Open seat", notes: "", personId: null, personIds: [] },
      ],
      tasks: [
        makeTask({ id: "t1", assigneeId: "p1" }),
        makeTask({ id: "t2", assigneeId: "p4" }),
        makeTask({ id: "t3", assigneeId: null }),
      ],
    });
    expect(projectPeopleCount(project)).toBe(4);

    const legacyRoles = makeProject({
      roles: [
        { id: "r1", title: "Lead", notes: "", personId: "p1", personIds: [] },
        { id: "r2", title: "Designer", notes: "", personId: "p2", personIds: [] },
      ],
    });
    expect(projectPeopleCount(legacyRoles)).toBe(2);
    expect(projectPeopleCount(makeProject())).toBe(0);
  });

  it("collects primary and extra assignments and counts extra people", () => {
    const task = makeTask({
      id: "t1",
      roleId: "r1",
      assigneeId: "p1",
      extraAssignments: [
        { personId: "p2", roleId: "r2" },
        { personId: "p1", roleId: "r3" },
        { personId: null, roleId: null },
      ],
    });
    expect(projectTaskAssignments(task)).toEqual([
      { personId: "p1", roleId: "r1" },
      { personId: "p2", roleId: "r2" },
    ]);
    expect(
      projectTaskAssignments(
        makeTask({
          roleId: null,
          assigneeId: "p2",
          extraAssignments: [{ personId: "p3", roleId: null }],
        }),
      ),
    ).toEqual([
      { personId: "p2", roleId: null },
      { personId: "p3", roleId: null },
    ]);
    expect(projectTaskAssignments(makeTask())).toEqual([]);
    expect(
      projectPeopleCount(
        makeProject({
          tasks: [task],
        }),
      ),
    ).toBe(2);
  });

  it("computes rounded completion progress", () => {
    expect(projectProgress(makeProject())).toBe(0);
    expect(
      projectProgress(
        makeProject({
          tasks: [
            makeTask({ id: "t1", status: "done", completedAt: "2026-12-18T09:00:00.000Z" }),
            makeTask({ id: "t2" }),
            makeTask({ id: "t3" }),
          ],
        }),
      ),
    ).toBe(33);
    expect(
      projectProgress(makeProject({ tasks: [makeTask({ status: "done" })] })),
    ).toBe(100);
  });

  it("flattens project tasks with project context", () => {
    const first = makeProject({
      id: "a",
      name: "Alpha",
      tasks: [makeTask({ id: "t1" })],
    });
    const second = makeProject({
      id: "b",
      name: "Beta",
      tasks: [makeTask({ id: "t2" }), makeTask({ id: "t3" })],
    });
    expect(projectTaskEntries([first, second])).toEqual([
      { id: "t1", projectId: "a", projectName: "Alpha", task: first.tasks[0] },
      { id: "t2", projectId: "b", projectName: "Beta", task: second.tasks[0] },
      { id: "t3", projectId: "b", projectName: "Beta", task: second.tasks[1] },
    ]);
  });
});
