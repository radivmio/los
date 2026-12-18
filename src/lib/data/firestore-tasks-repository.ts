import {
  collection,
  doc,
  getDoc,
  getDocs,
  runTransaction,
  setDoc,
  type Firestore,
} from "../firebase/firestore";
import {
  TASK_MAX_TAGS,
  TASK_TIME_MINUTES_MAX,
  TASK_TIME_MINUTES_MIN,
  isEnergyLevel,
  isTaskStatus,
  isValidDueDate,
  type Task,
  type TaskStatus,
} from "../domain/task";
import { StoreError } from "./store-error";
import type { TaskRepository } from "./tasks-repository";

export const TASKS_COLLECTION = "tasks";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function documentPath(id: string): string {
  return `${TASKS_COLLECTION}/${id}`;
}

/**
 * Converts a Firestore document into a Task. The document id is the
 * authoritative task id. Throws StoreError when the document does not match
 * the Task shape, so malformed data fails loudly instead of rendering blanks.
 */
export function parseTaskDocument(id: string, data: unknown): Task {
  if (typeof id !== "string" || id.trim().length === 0 || !isRecord(data)) {
    throw new StoreError("Unexpected task document: expected an object with an id.");
  }
  const {
    title,
    tags,
    timeMinutes,
    energy,
    dueDate,
    status: rawStatus,
    completedAt: rawCompletedAt,
    createdAt,
    updatedAt,
  } = data;
  // Older task documents predate status/completedAt; treat them as open.
  const status: TaskStatus =
    rawStatus === undefined || rawStatus === null ? "open" : (rawStatus as TaskStatus);
  const completedAt =
    rawCompletedAt === undefined || rawCompletedAt === null ? null : rawCompletedAt;
  if (
    typeof title !== "string" ||
    title.trim().length === 0 ||
    !Array.isArray(tags) ||
    tags.length === 0 ||
    tags.length > TASK_MAX_TAGS ||
    !tags.every((tag) => typeof tag === "string" && tag.trim().length > 0) ||
    typeof timeMinutes !== "number" ||
    !Number.isInteger(timeMinutes) ||
    timeMinutes < TASK_TIME_MINUTES_MIN ||
    timeMinutes > TASK_TIME_MINUTES_MAX ||
    !isEnergyLevel(energy) ||
    !isValidDueDate(dueDate) ||
    !isTaskStatus(status) ||
    (completedAt !== null && typeof completedAt !== "string") ||
    typeof createdAt !== "string" ||
    typeof updatedAt !== "string"
  ) {
    throw new StoreError(
      `Unexpected document shape for ${TASKS_COLLECTION}/${id}: title, tags, timeMinutes, energy, dueDate, status, completedAt, createdAt, and updatedAt are invalid.`,
    );
  }

  return {
    id,
    title,
    tags: [...(tags as string[])],
    timeMinutes,
    energy,
    dueDate,
    status,
    completedAt: completedAt as string | null,
    createdAt,
    updatedAt,
  };
}

function taskFields(task: Task) {
  return {
    title: task.title,
    tags: [...task.tags],
    timeMinutes: task.timeMinutes,
    energy: task.energy,
    dueDate: task.dueDate,
    status: task.status,
    completedAt: task.completedAt,
    createdAt: task.createdAt,
    updatedAt: task.updatedAt,
  };
}

export function createFirestoreTaskRepository(db: Firestore): TaskRepository {
  const tasks = () => collection(db, TASKS_COLLECTION);
  const taskRef = (id: string) => doc(db, TASKS_COLLECTION, id);

  return {
    async list() {
      const snapshot = await getDocs(tasks());
      return snapshot.docs.map((entry) => parseTaskDocument(entry.id, entry.data()));
    },

    async get(id) {
      const snapshot = await getDoc(taskRef(id));
      return snapshot.exists() ? parseTaskDocument(snapshot.id, snapshot.data()) : null;
    },

    async insert(task) {
      await setDoc(taskRef(task.id), taskFields(task));
      return { ...task, tags: [...task.tags] };
    },

    async update(id, update) {
      try {
        return await runTransaction(db, async (transaction) => {
          const reference = taskRef(id);
          const snapshot = await transaction.get(reference);
          if (!snapshot.exists()) {
            return null;
          }
          const current = parseTaskDocument(snapshot.id, snapshot.data());
          const next = update(current);
          transaction.set(reference, taskFields(next));
          return { ...next, tags: [...next.tags] };
        });
      } catch (error) {
        if (error instanceof StoreError) {
          throw error;
        }
        throw new StoreError(
          `Could not update ${documentPath(id)}: ${(error as Error).message}`,
        );
      }
    },

    async remove(id) {
      try {
        return await runTransaction(db, async (transaction) => {
          const reference = taskRef(id);
          const snapshot = await transaction.get(reference);
          if (!snapshot.exists()) {
            return false;
          }
          transaction.delete(reference);
          return true;
        });
      } catch (error) {
        if (error instanceof StoreError) {
          throw error;
        }
        throw new StoreError(
          `Could not remove ${documentPath(id)}: ${(error as Error).message}`,
        );
      }
    },
  };
}
