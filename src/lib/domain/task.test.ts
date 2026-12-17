import { describe, expect, it } from "vitest";
import { ValidationError } from "./errors";
import {
  TASK_MAX_TAGS,
  TASK_TAG_MAX_LENGTH,
  TASK_TIME_MINUTES_MAX,
  TASK_TIME_MINUTES_MIN,
  TASK_TITLE_MAX_LENGTH,
  compareTasksByDueDate,
  isValidDueDate,
  parseTaskDraft,
  type Task,
} from "./task";

function validInput(overrides: Record<string, unknown> = {}) {
  return {
    title: "  Call the bank ",
    tags: "admin, phone",
    timeMinutes: 30,
    energy: "medium",
    dueDate: "2026-12-20",
    ...overrides,
  };
}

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

function makeTask(overrides: Partial<Task> = {}): Task {
  return {
    id: "t1",
    title: "Task",
    tags: ["admin"],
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

describe("parseTaskDraft", () => {
  it("normalizes title, tags, time, energy, and due date", () => {
    expect(
      parseTaskDraft(
        validInput({
          title: "  Call the bank ",
          tags: " Admin, #Phone , admin, deep  work ",
          timeMinutes: 45,
          energy: "high",
          dueDate: " 2026-12-20 ",
        }),
      ),
    ).toEqual({
      title: "Call the bank",
      tags: ["admin", "phone", "deep work"],
      timeMinutes: 45,
      energy: "high",
      dueDate: "2026-12-20",
      status: "open",
    });
  });

  it("defaults status to open and accepts done", () => {
    expect(parseTaskDraft(validInput()).status).toBe("open");
    expect(parseTaskDraft(validInput({ status: "done" })).status).toBe("done");
    expectFieldError(
      () => parseTaskDraft(validInput({ status: "archived" })),
      "status",
      /open or done/i,
    );
  });

  it("accepts an array of tags as well as a comma-separated string", () => {
    const draft = parseTaskDraft(validInput({ tags: [" Errand ", "phone", "#errand"] }));
    expect(draft.tags).toEqual(["errand", "phone"]);
  });

  it("requires every field", () => {
    try {
      parseTaskDraft({});
      throw new Error("Expected failure");
    } catch (error) {
      expect(error).toBeInstanceOf(ValidationError);
      expect((error as ValidationError).fields).toEqual({
        title: "Title is required.",
        tags: "Add at least one tag.",
        timeMinutes: "Time needed is required.",
        energy: "Energy needed is required.",
        dueDate: "Due date is required.",
      });
    }
  });

  it("rejects blank or overly long titles", () => {
    expectFieldError(() => parseTaskDraft(validInput({ title: "   " })), "title", /required/i);
    expectFieldError(
      () => parseTaskDraft(validInput({ title: "a".repeat(TASK_TITLE_MAX_LENGTH + 1) })),
      "title",
      new RegExp(String(TASK_TITLE_MAX_LENGTH)),
    );
    expect(
      parseTaskDraft(validInput({ title: "a".repeat(TASK_TITLE_MAX_LENGTH) })).title,
    ).toHaveLength(TASK_TITLE_MAX_LENGTH);
  });

  it("rejects empty, non-text, oversized, and too many tags", () => {
    expectFieldError(() => parseTaskDraft(validInput({ tags: " , # " })), "tags", /at least one/i);
    expectFieldError(() => parseTaskDraft(validInput({ tags: 42 })), "tags", /text/i);
    expectFieldError(
      () => parseTaskDraft(validInput({ tags: ["ok", 7] })),
      "tags",
      /each tag/i,
    );
    expectFieldError(
      () => parseTaskDraft(validInput({ tags: "a".repeat(TASK_TAG_MAX_LENGTH + 1) })),
      "tags",
      new RegExp(String(TASK_TAG_MAX_LENGTH)),
    );
    const tooMany = Array.from({ length: TASK_MAX_TAGS + 1 }, (_, index) => `tag${index}`);
    expectFieldError(
      () => parseTaskDraft(validInput({ tags: tooMany })),
      "tags",
      new RegExp(String(TASK_MAX_TAGS)),
    );
  });

  it("rejects non-integer, out-of-range, and missing time", () => {
    expectFieldError(
      () => parseTaskDraft(validInput({ timeMinutes: undefined })),
      "timeMinutes",
      /required/i,
    );
    expectFieldError(
      () => parseTaskDraft(validInput({ timeMinutes: "30" })),
      "timeMinutes",
      /whole number/i,
    );
    expectFieldError(
      () => parseTaskDraft(validInput({ timeMinutes: 12.5 })),
      "timeMinutes",
      /whole number/i,
    );
    expectFieldError(
      () => parseTaskDraft(validInput({ timeMinutes: TASK_TIME_MINUTES_MIN - 1 })),
      "timeMinutes",
    );
    expectFieldError(
      () => parseTaskDraft(validInput({ timeMinutes: TASK_TIME_MINUTES_MAX + 1 })),
      "timeMinutes",
    );
    expect(
      parseTaskDraft(validInput({ timeMinutes: TASK_TIME_MINUTES_MIN })).timeMinutes,
    ).toBe(TASK_TIME_MINUTES_MIN);
    expect(
      parseTaskDraft(validInput({ timeMinutes: TASK_TIME_MINUTES_MAX })).timeMinutes,
    ).toBe(TASK_TIME_MINUTES_MAX);
  });

  it("rejects unknown or missing energy levels", () => {
    expectFieldError(() => parseTaskDraft(validInput({ energy: "" })), "energy", /required/i);
    expectFieldError(
      () => parseTaskDraft(validInput({ energy: "extreme" })),
      "energy",
      /low, medium, or high/i,
    );
    for (const energy of ["low", "medium", "high"]) {
      expect(parseTaskDraft(validInput({ energy })).energy).toBe(energy);
    }
  });

  it("rejects malformed or impossible due dates", () => {
    expectFieldError(
      () => parseTaskDraft(validInput({ dueDate: "" })),
      "dueDate",
      /required/i,
    );
    expectFieldError(
      () => parseTaskDraft(validInput({ dueDate: "20-12-2026" })),
      "dueDate",
      /YYYY-MM-DD/,
    );
    expectFieldError(
      () => parseTaskDraft(validInput({ dueDate: "2026-02-30" })),
      "dueDate",
      /real date/i,
    );
    expectFieldError(
      () => parseTaskDraft(validInput({ dueDate: 20261220 })),
      "dueDate",
      /real date/i,
    );
  });

  it("validates calendar dates including leap years", () => {
    expect(isValidDueDate("2026-12-20")).toBe(true);
    expect(isValidDueDate("2024-02-29")).toBe(true);
    expect(isValidDueDate("2026-02-29")).toBe(false);
    expect(isValidDueDate("2026-13-01")).toBe(false);
    expect(isValidDueDate("not-a-date")).toBe(false);
  });
});

describe("compareTasksByDueDate", () => {
  it("orders by due date, then creation time, then title", () => {
    const tasks = [
      makeTask({ id: "late", dueDate: "2026-12-25" }),
      makeTask({ id: "early", dueDate: "2026-12-18" }),
      makeTask({
        id: "same-later",
        dueDate: "2026-12-20",
        createdAt: "2026-12-17T10:00:00.000Z",
      }),
      makeTask({
        id: "same-earlier",
        dueDate: "2026-12-20",
        createdAt: "2026-12-17T08:00:00.000Z",
      }),
    ];
    expect([...tasks].sort(compareTasksByDueDate).map((task) => task.id)).toEqual([
      "early",
      "same-earlier",
      "same-later",
      "late",
    ]);
  });
});
