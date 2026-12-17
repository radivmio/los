import type { Task, TaskDraft } from "../domain/task";
import { request } from "./api-client";

export { ApiError } from "./api-client";

function taskUrl(id: string): string {
  return `/api/tasks/${encodeURIComponent(id)}`;
}

export async function createTaskRequest(input: TaskDraft): Promise<Task> {
  const body = await request<{ task: Task }>("/api/tasks", {
    method: "POST",
    body: JSON.stringify(input),
  });
  return body.task;
}

export async function updateTaskRequest(id: string, input: TaskDraft): Promise<Task> {
  const body = await request<{ task: Task }>(taskUrl(id), {
    method: "PATCH",
    body: JSON.stringify(input),
  });
  return body.task;
}

export async function deleteTaskRequest(id: string): Promise<void> {
  await request<void>(taskUrl(id), { method: "DELETE" });
}
