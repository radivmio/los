import { beforeEach, describe, expect, it, vi } from "vitest";
import { createInMemoryTaskRepository } from "../../test/support/in-memory-task-repository";
import { StoreError, type TaskRepository } from "../data/tasks-repository";
import { NotFoundError, ValidationError } from "../domain/errors";
import * as tasks from "./tasks-service";

let repository: TaskRepository;

beforeEach(() => {
  repository = createInMemoryTaskRepository();
});

function taskInput(overrides: Record<string, unknown> = {}) {
  return {
    title: "Call the bank",
    tags: ["admin", "phone"],
    timeMinutes: 30,
    energy: "medium",
    dueDate: "2026-12-20",
    ...overrides,
  };
}

describe("tasks service", () => {
  it("starts with an empty inbox", async () => {
    await expect(tasks.listTasks(repository)).resolves.toEqual([]);
  });

  it("creates a task with normalized fields and timestamps", async () => {
    const now = new Date("2026-12-17T09:00:00.000Z");
    const task = await tasks.createTask(
      {
        title: "  Call the bank ",
        tags: " Admin, #Phone , admin ",
        timeMinutes: 45,
        energy: "high",
        dueDate: "2026-12-20",
      },
      now,
      repository,
    );

    expect(task.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(task).toMatchObject({
      title: "Call the bank",
      tags: ["admin", "phone"],
      timeMinutes: 45,
      energy: "high",
      dueDate: "2026-12-20",
      status: "open",
      completedAt: null,
      createdAt: "2026-12-17T09:00:00.000Z",
      updatedAt: "2026-12-17T09:00:00.000Z",
    });

    await expect(repository.list()).resolves.toEqual([task]);
  });

  it("rejects invalid tasks without writing anything", async () => {
    const insertSpy = vi.spyOn(repository, "insert");
    await expect(
      tasks.createTask({ title: "", tags: [], timeMinutes: 0, energy: "medium", dueDate: "bad" }, new Date(), repository),
    ).rejects.toBeInstanceOf(ValidationError);
    expect(insertSpy).not.toHaveBeenCalled();
    await expect(repository.list()).resolves.toEqual([]);
  });

  it("lists tasks by due date, then creation time", async () => {
    const base = new Date("2026-12-17T09:00:00.000Z");
    await tasks.createTask(taskInput({ title: "Later", dueDate: "2026-12-25" }), base, repository);
    await tasks.createTask(
      taskInput({ title: "Second same day", dueDate: "2026-12-18" }),
      new Date("2026-12-17T09:05:00.000Z"),
      repository,
    );
    await tasks.createTask(
      taskInput({ title: "First same day", dueDate: "2026-12-18" }),
      new Date("2026-12-17T09:01:00.000Z"),
      repository,
    );

    const titles = (await tasks.listTasks(repository)).map((task) => task.title);
    expect(titles).toEqual(["First same day", "Second same day", "Later"]);
  });

  it("finds, gets, updates, and deletes tasks", async () => {
    const created = await tasks.createTask(
      taskInput(),
      new Date("2026-12-17T09:00:00.000Z"),
      repository,
    );

    await expect(tasks.findTask(created.id, repository)).resolves.toEqual(created);
    await expect(tasks.findTask("missing", repository)).resolves.toBeNull();
    await expect(tasks.getTask(created.id, repository)).resolves.toEqual(created);
    await expect(tasks.getTask("missing", repository)).rejects.toBeInstanceOf(NotFoundError);

    const updated = await tasks.updateTask(
      created.id,
      taskInput({
        title: "Call the bank back",
        tags: ["admin", "urgent"],
        timeMinutes: 60,
        energy: "low",
        dueDate: "2026-12-22",
      }),
      new Date("2026-12-18T10:00:00.000Z"),
      repository,
    );
    expect(updated).toMatchObject({
      id: created.id,
      title: "Call the bank back",
      tags: ["admin", "urgent"],
      timeMinutes: 60,
      energy: "low",
      dueDate: "2026-12-22",
      createdAt: created.createdAt,
      updatedAt: "2026-12-18T10:00:00.000Z",
    });

    await expect(
      tasks.updateTask("missing", taskInput(), new Date(), repository),
    ).rejects.toBeInstanceOf(NotFoundError);

    await tasks.deleteTask(created.id, repository);
    await expect(tasks.listTasks(repository)).resolves.toEqual([]);
    await expect(tasks.deleteTask(created.id, repository)).rejects.toBeInstanceOf(NotFoundError);
  });

  it("tracks completion timestamps when a task is marked done and reopened", async () => {
    const created = await tasks.createTask(
      taskInput(),
      new Date("2026-12-17T09:00:00.000Z"),
      repository,
    );
    expect(created.status).toBe("open");
    expect(created.completedAt).toBeNull();

    const done = await tasks.updateTask(
      created.id,
      taskInput({ status: "done" }),
      new Date("2026-12-18T10:00:00.000Z"),
      repository,
    );
    expect(done.status).toBe("done");
    expect(done.completedAt).toBe("2026-12-18T10:00:00.000Z");

    const editedWhileDone = await tasks.updateTask(
      created.id,
      taskInput({ status: "done", title: "Call the bank back" }),
      new Date("2026-12-19T10:00:00.000Z"),
      repository,
    );
    expect(editedWhileDone.completedAt).toBe("2026-12-18T10:00:00.000Z");

    const reopened = await tasks.updateTask(
      created.id,
      taskInput({ status: "open" }),
      new Date("2026-12-20T10:00:00.000Z"),
      repository,
    );
    expect(reopened.status).toBe("open");
    expect(reopened.completedAt).toBeNull();

    const createdDone = await tasks.createTask(
      taskInput({ title: "Already done", status: "done" }),
      new Date("2026-12-21T09:00:00.000Z"),
      repository,
    );
    expect(createdDone.status).toBe("done");
    expect(createdDone.completedAt).toBe("2026-12-21T09:00:00.000Z");
  });

  it("validates updates before touching storage", async () => {
    const created = await tasks.createTask(taskInput(), new Date(), repository);
    const updateSpy = vi.spyOn(repository, "update");

    await expect(
      tasks.updateTask(created.id, taskInput({ energy: "max" }), new Date(), repository),
    ).rejects.toBeInstanceOf(ValidationError);
    expect(updateSpy).not.toHaveBeenCalled();
  });

  it("keeps every write when requests overlap", async () => {
    const creates = Array.from({ length: 10 }, (_, index) =>
      tasks.createTask(
        taskInput({ title: `Task ${String(index).padStart(2, "0")}` }),
        new Date(),
        repository,
      ),
    );
    const created = await Promise.all(creates);
    expect(new Set(created.map((task) => task.id)).size).toBe(10);
    await expect(tasks.listTasks(repository)).resolves.toHaveLength(10);
  });

  it("propagates repository failures instead of pretending the write succeeded", async () => {
    const failure = new StoreError("Firestore unavailable");
    vi.spyOn(repository, "list").mockRejectedValueOnce(failure);
    await expect(tasks.listTasks(repository)).rejects.toBe(failure);

    vi.spyOn(repository, "insert").mockRejectedValueOnce(failure);
    await expect(tasks.createTask(taskInput(), new Date(), repository)).rejects.toBe(failure);
  });
});
