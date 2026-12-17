import { randomUUID } from "node:crypto";
import type { TaskRepository } from "../data/tasks-repository";
import { getTaskRepository } from "../data/tasks-store";
import { NotFoundError } from "../domain/errors";
import { compareTasksByDueDate, parseTaskDraft, type Task } from "../domain/task";

export async function listTasks(
  repository: TaskRepository = getTaskRepository(),
): Promise<Task[]> {
  const tasks = await repository.list();
  return [...tasks].sort(compareTasksByDueDate);
}

export async function findTask(
  id: string,
  repository: TaskRepository = getTaskRepository(),
): Promise<Task | null> {
  return repository.get(id);
}

export async function getTask(
  id: string,
  repository: TaskRepository = getTaskRepository(),
): Promise<Task> {
  const task = await repository.get(id);
  if (!task) {
    throw new NotFoundError("Task not found.");
  }
  return task;
}

export async function createTask(
  input: unknown,
  now: Date = new Date(),
  repository: TaskRepository = getTaskRepository(),
): Promise<Task> {
  const draft = parseTaskDraft(input);
  const timestamp = now.toISOString();
  const task: Task = {
    id: randomUUID(),
    title: draft.title,
    tags: [...draft.tags],
    timeMinutes: draft.timeMinutes,
    energy: draft.energy,
    dueDate: draft.dueDate,
    status: draft.status,
    completedAt: draft.status === "done" ? timestamp : null,
    createdAt: timestamp,
    updatedAt: timestamp,
  };
  return repository.insert(task);
}

export async function updateTask(
  id: string,
  input: unknown,
  now: Date = new Date(),
  repository: TaskRepository = getTaskRepository(),
): Promise<Task> {
  const draft = parseTaskDraft(input);
  const timestamp = now.toISOString();
  const updated = await repository.update(id, (task) => {
    let completedAt: string | null = null;
    if (draft.status === "done") {
      completedAt =
        task.status === "done" && task.completedAt ? task.completedAt : timestamp;
    }
    return {
      ...task,
      title: draft.title,
      tags: [...draft.tags],
      timeMinutes: draft.timeMinutes,
      energy: draft.energy,
      dueDate: draft.dueDate,
      status: draft.status,
      completedAt,
      updatedAt: timestamp,
    };
  });
  if (!updated) {
    throw new NotFoundError("Task not found.");
  }
  return updated;
}

export async function deleteTask(
  id: string,
  repository: TaskRepository = getTaskRepository(),
): Promise<void> {
  const removed = await repository.remove(id);
  if (!removed) {
    throw new NotFoundError("Task not found.");
  }
}
