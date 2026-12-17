import { beforeEach, describe, expect, it, vi } from "vitest";
import type { TaskRepository } from "@/lib/data/tasks-repository";
import { createInMemoryTaskRepository } from "@/test/support/in-memory-task-repository";
import { GET as listTasksRoute, POST as createTaskRoute } from "./route";
import {
  DELETE as deleteTaskRoute,
  GET as getTaskRoute,
  PATCH as updateTaskRoute,
} from "./[id]/route";

const mocks = vi.hoisted(() => ({
  repository: null as TaskRepository | null,
}));

vi.mock("@/lib/data/tasks-store", () => ({
  getTaskRepository: () => {
    if (mocks.repository === null) {
      throw new Error("Test repository was not initialised.");
    }
    return mocks.repository;
  },
}));

beforeEach(() => {
  mocks.repository = createInMemoryTaskRepository();
});

function jsonRequest(method: string, body?: unknown): Request {
  return new Request("http://localhost/api/tasks", {
    method,
    headers: { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

function rawRequest(method: string, body: string): Request {
  return new Request("http://localhost/api/tasks", {
    method,
    headers: { "content-type": "application/json" },
    body,
  });
}

function context(id: string) {
  return { params: Promise.resolve({ id }) };
}

function validTask() {
  return {
    title: "Call the bank",
    tags: ["admin", "phone"],
    timeMinutes: 30,
    energy: "medium",
    dueDate: "2026-12-20",
  };
}

describe("tasks API", () => {
  it("lists an empty inbox", async () => {
    const response = await listTasksRoute();
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ tasks: [] });
  });

  it("creates a task and returns it in the list", async () => {
    const created = await createTaskRoute(
      jsonRequest("POST", { ...validTask(), title: "  Call the bank " }),
    );
    expect(created.status).toBe(201);
    const { task } = await created.json();
    expect(task).toMatchObject({
      title: "Call the bank",
      tags: ["admin", "phone"],
      timeMinutes: 30,
      energy: "medium",
      dueDate: "2026-12-20",
      status: "open",
      completedAt: null,
    });

    const list = await listTasksRoute();
    await expect(list.json()).resolves.toEqual({ tasks: [task] });
  });

  it("marks a task done and reopens it through PATCH", async () => {
    const created = await createTaskRoute(jsonRequest("POST", validTask()));
    const { task } = await created.json();

    const doneRes = await updateTaskRoute(
      jsonRequest("PATCH", { ...validTask(), status: "done" }),
      context(task.id),
    );
    expect(doneRes.status).toBe(200);
    const { task: done } = await doneRes.json();
    expect(done.status).toBe("done");
    expect(typeof done.completedAt).toBe("string");

    const openRes = await updateTaskRoute(
      jsonRequest("PATCH", { ...validTask(), status: "open" }),
      context(task.id),
    );
    const { task: reopened } = await openRes.json();
    expect(reopened.status).toBe("open");
    expect(reopened.completedAt).toBeNull();
  });

  it("rejects invalid tasks with field errors", async () => {
    const response = await createTaskRoute(
      jsonRequest("POST", { title: "", tags: " ", timeMinutes: 0, energy: "max", dueDate: "" }),
    );
    expect(response.status).toBe(400);
    const body = await response.json();
    expect(body.error.code).toBe("VALIDATION_ERROR");
    expect(body.error.fields).toMatchObject({
      title: "Title is required.",
      tags: "Add at least one tag.",
      timeMinutes: expect.stringMatching(/whole number/),
      energy: "Energy needed must be low, medium, or high.",
      dueDate: "Due date is required.",
    });
  });

  it("rejects malformed JSON bodies", async () => {
    const response = await createTaskRoute(rawRequest("POST", "{ nope"));
    expect(response.status).toBe(400);
    const body = await response.json();
    expect(body.error.code).toBe("INVALID_JSON");
  });

  it("returns 404 with a stable code for unknown ids", async () => {
    const response = await getTaskRoute(jsonRequest("GET"), context("missing"));
    expect(response.status).toBe(404);
    const body = await response.json();
    expect(body.error.code).toBe("NOT_FOUND");
  });

  it("returns a task by id", async () => {
    const created = await createTaskRoute(jsonRequest("POST", validTask()));
    const { task } = await created.json();
    const response = await getTaskRoute(jsonRequest("GET"), context(task.id));
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ task });
  });

  it("updates a task", async () => {
    const created = await createTaskRoute(jsonRequest("POST", validTask()));
    const { task } = await created.json();
    const response = await updateTaskRoute(
      jsonRequest("PATCH", {
        title: "Call the bank back",
        tags: ["admin"],
        timeMinutes: 60,
        energy: "high",
        dueDate: "2026-12-22",
      }),
      context(task.id),
    );
    expect(response.status).toBe(200);
    const { task: updated } = await response.json();
    expect(updated).toMatchObject({
      id: task.id,
      title: "Call the bank back",
      tags: ["admin"],
      timeMinutes: 60,
      energy: "high",
      dueDate: "2026-12-22",
    });
  });

  it("validates updates and reports unknown ids", async () => {
    const created = await createTaskRoute(jsonRequest("POST", validTask()));
    const { task } = await created.json();

    const invalid = await updateTaskRoute(
      jsonRequest("PATCH", { ...validTask(), dueDate: "not-a-date" }),
      context(task.id),
    );
    expect(invalid.status).toBe(400);
    expect((await invalid.json()).error.fields.dueDate).toMatch(/YYYY-MM-DD/);

    const missing = await updateTaskRoute(jsonRequest("PATCH", validTask()), context("missing"));
    expect(missing.status).toBe(404);

    const malformed = await updateTaskRoute(rawRequest("PATCH", "nope"), context(task.id));
    expect(malformed.status).toBe(400);
  });

  it("deletes a task", async () => {
    const created = await createTaskRoute(jsonRequest("POST", validTask()));
    const { task } = await created.json();

    const removed = await deleteTaskRoute(jsonRequest("DELETE"), context(task.id));
    expect(removed.status).toBe(204);

    const after = await getTaskRoute(jsonRequest("GET"), context(task.id));
    expect(after.status).toBe(404);
  });

  it("returns a 500 envelope when storage fails unexpectedly", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.spyOn(mocks.repository!, "list").mockRejectedValueOnce(new Error("Firestore unavailable"));

    const response = await listTasksRoute();
    expect(response.status).toBe(500);
    const body = await response.json();
    expect(body.error.code).toBe("INTERNAL_ERROR");
    expect(errorSpy).toHaveBeenCalled();
  });
});
