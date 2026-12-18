import {
  collection,
  doc,
  getDoc,
  getDocs,
  runTransaction,
  setDoc,
  type Firestore,
} from "firebase/firestore";
import {
  PROJECT_DESCRIPTION_MAX_LENGTH,
  PROJECT_NAME_MAX_LENGTH,
  PROJECT_ROLE_NOTES_MAX_LENGTH,
  PROJECT_ROLE_TITLE_MAX_LENGTH,
  PROJECT_TASK_MAX_TAGS,
  PROJECT_TASK_TIME_MINUTES_MAX,
  PROJECT_TASK_TIME_MINUTES_MIN,
  PROJECT_TASK_TITLE_MAX_LENGTH,
  isProjectStatus,
  projectRolePersonIds,
  type Project,
  type ProjectRole,
  type ProjectTask,
  type ProjectTaskAssignment,
} from "../domain/project";
import { isEnergyLevel, isTaskStatus, isValidDueDate } from "../domain/task";
import { StoreError } from "./store-error";
import type { ProjectRepository } from "./projects-repository";

export const PROJECTS_COLLECTION = "projects";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function documentPath(id: string): string {
  return `${PROJECTS_COLLECTION}/${id}`;
}

function isNonEmptyText(value: unknown, maxLength?: number): value is string {
  if (typeof value !== "string") {
    return false;
  }
  const trimmed = value.trim();
  if (trimmed.length === 0) {
    return false;
  }
  return maxLength === undefined || trimmed.length <= maxLength;
}

function isOptionalId(value: unknown): value is string | null {
  return value === null || isNonEmptyText(value);
}

function parseRoleDocument(raw: unknown): ProjectRole {
  if (!isRecord(raw)) {
    throw new StoreError("Unexpected project role: expected an object.");
  }
  const { id, title, notes } = raw;
  if (
    !isNonEmptyText(id) ||
    !isNonEmptyText(title, PROJECT_ROLE_TITLE_MAX_LENGTH) ||
    typeof notes !== "string" ||
    notes.length > PROJECT_ROLE_NOTES_MAX_LENGTH
  ) {
    throw new StoreError(
      "Unexpected project role: id, title, and notes are invalid.",
    );
  }
  const hasPersonIds = raw.personIds !== undefined;
  const hasLegacyPersonId = raw.personId !== undefined;
  if (!hasPersonIds && !hasLegacyPersonId) {
    throw new StoreError(
      "Unexpected project role: personIds or personId is required.",
    );
  }
  const personIds: string[] = [];
  if (hasPersonIds) {
    if (!Array.isArray(raw.personIds)) {
      throw new StoreError("Unexpected project role: personIds must be a list.");
    }
    for (const entry of raw.personIds) {
      if (!isNonEmptyText(entry)) {
        throw new StoreError("Unexpected project role: personIds are invalid.");
      }
      const personId = entry.trim();
      if (!personIds.includes(personId)) {
        personIds.push(personId);
      }
    }
  }
  if (hasLegacyPersonId && !isOptionalId(raw.personId)) {
    throw new StoreError("Unexpected project role: personId is invalid.");
  }
  if (!hasPersonIds && typeof raw.personId === "string") {
    personIds.push(raw.personId.trim());
  }
  return { id, title, notes, personId: personIds[0] ?? null, personIds };
}

function parseAssignmentDocument(raw: unknown): ProjectTaskAssignment {
  if (!isRecord(raw)) {
    throw new StoreError(
      "Unexpected project task assignment: expected an object with personId and roleId.",
    );
  }
  const { personId, roleId } = raw;
  if (!isOptionalId(personId) || !isOptionalId(roleId)) {
    throw new StoreError(
      "Unexpected project task assignment: personId and roleId are invalid.",
    );
  }
  return { personId, roleId };
}

function parseProjectTaskDocument(raw: unknown): ProjectTask {
  if (!isRecord(raw)) {
    throw new StoreError("Unexpected project task: expected an object.");
  }
  const {
    id,
    title,
    tags,
    timeMinutes,
    energy,
    dueDate,
    status,
    completedAt,
    roleId,
    assigneeId,
    createdAt,
    updatedAt,
  } = raw;
  if (
    !isNonEmptyText(id) ||
    !isNonEmptyText(title, PROJECT_TASK_TITLE_MAX_LENGTH) ||
    !Array.isArray(tags) ||
    tags.length === 0 ||
    tags.length > PROJECT_TASK_MAX_TAGS ||
    !tags.every((tag) => isNonEmptyText(tag)) ||
    typeof timeMinutes !== "number" ||
    !Number.isInteger(timeMinutes) ||
    timeMinutes < PROJECT_TASK_TIME_MINUTES_MIN ||
    timeMinutes > PROJECT_TASK_TIME_MINUTES_MAX ||
    !isEnergyLevel(energy) ||
    !isValidDueDate(dueDate) ||
    !isTaskStatus(status) ||
    (completedAt !== null && typeof completedAt !== "string") ||
    !isOptionalId(roleId) ||
    !isOptionalId(assigneeId) ||
    typeof createdAt !== "string" ||
    typeof updatedAt !== "string"
  ) {
    throw new StoreError(
      "Unexpected project task: title, tags, timeMinutes, energy, dueDate, status, completedAt, roleId, assigneeId, createdAt, and updatedAt are invalid.",
    );
  }
  let extraAssignments: ProjectTaskAssignment[] | undefined;
  if (raw.extraAssignments !== undefined) {
    if (!Array.isArray(raw.extraAssignments)) {
      throw new StoreError(
        "Unexpected project task: extraAssignments must be a list.",
      );
    }
    extraAssignments = raw.extraAssignments.map(parseAssignmentDocument);
  }
  return {
    id,
    title,
    tags: [...(tags as string[])],
    timeMinutes,
    energy,
    dueDate,
    status,
    completedAt,
    roleId,
    assigneeId,
    ...(extraAssignments && extraAssignments.length > 0 ? { extraAssignments } : {}),
    createdAt,
    updatedAt,
  };
}

/**
 * Converts a Firestore document into a Project. The document id is the
 * authoritative project id. Throws StoreError when the document does not match
 * the Project shape, so malformed data fails loudly instead of rendering blanks.
 */
export function parseProjectDocument(id: string, data: unknown): Project {
  if (!isNonEmptyText(id) || !isRecord(data)) {
    throw new StoreError("Unexpected project document: expected an object with an id.");
  }
  const {
    name,
    description,
    status,
    startDate,
    dueDate,
    roles,
    tasks,
    createdAt,
    updatedAt,
  } = data;
  if (
    !isNonEmptyText(name, PROJECT_NAME_MAX_LENGTH) ||
    typeof description !== "string" ||
    description.length > PROJECT_DESCRIPTION_MAX_LENGTH ||
    !isProjectStatus(status) ||
    !isValidDueDate(startDate) ||
    !isValidDueDate(dueDate) ||
    dueDate < startDate ||
    !Array.isArray(roles) ||
    !Array.isArray(tasks) ||
    typeof createdAt !== "string" ||
    typeof updatedAt !== "string"
  ) {
    throw new StoreError(
      `Unexpected document shape for ${PROJECTS_COLLECTION}/${id}: name, description, status, startDate, dueDate, roles, tasks, createdAt, and updatedAt are invalid.`,
    );
  }

  const parsedRoles = roles.map(parseRoleDocument);
  const roleIds = new Set(parsedRoles.map((role) => role.id));
  if (roleIds.size !== parsedRoles.length) {
    throw new StoreError(`Unexpected document shape for ${PROJECTS_COLLECTION}/${id}: duplicate role ids.`);
  }

  const parsedTasks = tasks.map(parseProjectTaskDocument);
  const taskIds = new Set(parsedTasks.map((task) => task.id));
  if (taskIds.size !== parsedTasks.length) {
    throw new StoreError(`Unexpected document shape for ${PROJECTS_COLLECTION}/${id}: duplicate task ids.`);
  }

  return {
    id,
    name,
    description,
    status,
    startDate,
    dueDate,
    roles: parsedRoles,
    tasks: parsedTasks,
    createdAt,
    updatedAt,
  };
}

function cloneTask(task: ProjectTask): ProjectTask {
  return {
    ...task,
    tags: [...task.tags],
    ...(task.extraAssignments
      ? { extraAssignments: task.extraAssignments.map((entry) => ({ ...entry })) }
      : {}),
  };
}

function cloneRole(role: ProjectRole): ProjectRole {
  const personIds = projectRolePersonIds(role);
  return {
    id: role.id,
    title: role.title,
    notes: role.notes,
    personId: personIds[0] ?? null,
    personIds,
  };
}

function cloneProject(project: Project): Project {
  return {
    ...project,
    roles: project.roles.map(cloneRole),
    tasks: project.tasks.map(cloneTask),
  };
}

function projectFields(project: Project) {
  return {
    name: project.name,
    description: project.description,
    status: project.status,
    startDate: project.startDate,
    dueDate: project.dueDate,
    roles: project.roles.map(cloneRole),
    tasks: project.tasks.map(cloneTask),
    createdAt: project.createdAt,
    updatedAt: project.updatedAt,
  };
}

export function createFirestoreProjectRepository(db: Firestore): ProjectRepository {
  const projects = () => collection(db, PROJECTS_COLLECTION);
  const projectRef = (id: string) => doc(db, PROJECTS_COLLECTION, id);

  return {
    async list() {
      try {
        const snapshot = await getDocs(projects());
        return snapshot.docs.map((entry) => parseProjectDocument(entry.id, entry.data()));
      } catch (error) {
        if (error instanceof StoreError) {
          throw error;
        }
        throw new StoreError(
          `Could not list ${PROJECTS_COLLECTION}: ${(error as Error).message}`,
        );
      }
    },

    async get(id) {
      try {
        const snapshot = await getDoc(projectRef(id));
        return snapshot.exists() ? parseProjectDocument(snapshot.id, snapshot.data()) : null;
      } catch (error) {
        if (error instanceof StoreError) {
          throw error;
        }
        throw new StoreError(
          `Could not read ${documentPath(id)}: ${(error as Error).message}`,
        );
      }
    },

    async insert(project) {
      try {
        const next = cloneProject(project);
        await setDoc(projectRef(project.id), projectFields(next));
        return cloneProject(next);
      } catch (error) {
        if (error instanceof StoreError) {
          throw error;
        }
        throw new StoreError(
          `Could not create ${documentPath(project.id)}: ${(error as Error).message}`,
        );
      }
    },

    async update(id, update) {
      try {
        return await runTransaction(db, async (transaction) => {
          const reference = projectRef(id);
          const snapshot = await transaction.get(reference);
          if (!snapshot.exists()) {
            return null;
          }
          const current = parseProjectDocument(snapshot.id, snapshot.data());
          const next = update(current);
          transaction.set(reference, projectFields(next));
          return cloneProject(next);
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
          const reference = projectRef(id);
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
