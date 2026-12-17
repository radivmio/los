import type { TaskRepository } from "@/lib/data/tasks-repository";
import type { Task } from "@/lib/domain/task";

function cloneTask(task: Task): Task {
  return { ...task, tags: [...task.tags] };
}

/** In-memory TaskRepository used by service and API route tests. */
export function createInMemoryTaskRepository(seed: Task[] = []): TaskRepository {
  const tasks = new Map<string, Task>(seed.map((task) => [task.id, cloneTask(task)]));

  return {
    async list() {
      return Array.from(tasks.values(), cloneTask);
    },
    async get(id) {
      const task = tasks.get(id);
      return task ? cloneTask(task) : null;
    },
    async insert(task) {
      tasks.set(task.id, cloneTask(task));
      return cloneTask(task);
    },
    async update(id, update) {
      const current = tasks.get(id);
      if (!current) {
        return null;
      }
      const next = update(cloneTask(current));
      tasks.set(id, cloneTask(next));
      return cloneTask(next);
    },
    async remove(id) {
      return tasks.delete(id);
    },
  };
}
