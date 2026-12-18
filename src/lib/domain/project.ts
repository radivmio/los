import { ValidationError } from "./errors";
import { parseTagList } from "./tags";
import {
  TASK_MAX_TAGS,
  TASK_TAG_MAX_LENGTH,
  TASK_TIME_MINUTES_MAX,
  TASK_TIME_MINUTES_MIN,
  TASK_TITLE_MAX_LENGTH,
  isEnergyLevel,
  isTaskStatus,
  isValidDueDate,
  type EnergyLevel,
  type TaskStatus,
} from "./task";

export const PROJECT_NAME_MAX_LENGTH = 100;
export const PROJECT_DESCRIPTION_MAX_LENGTH = 1000;
export const PROJECT_ROLE_TITLE_MAX_LENGTH = 80;
export const PROJECT_ROLE_NOTES_MAX_LENGTH = 400;
export const PROJECT_TASK_TITLE_MAX_LENGTH = TASK_TITLE_MAX_LENGTH;
export const PROJECT_TASK_TAG_MAX_LENGTH = TASK_TAG_MAX_LENGTH;
export const PROJECT_TASK_MAX_TAGS = TASK_MAX_TAGS;
export const PROJECT_TASK_TIME_MINUTES_MIN = TASK_TIME_MINUTES_MIN;
export const PROJECT_TASK_TIME_MINUTES_MAX = TASK_TIME_MINUTES_MAX;

export const PROJECT_STATUSES = ["active", "paused", "completed"] as const;
export type ProjectStatus = (typeof PROJECT_STATUSES)[number];

export const PROJECT_STATUS_LABELS: Record<ProjectStatus, string> = {
  active: "Active",
  paused: "Paused",
  completed: "Completed",
};

/** A named seat on a project, optionally held by any number of people. */
export interface ProjectRole {
  id: string;
  title: string;
  notes: string;
  /** Legacy mirror of `personIds[0] ?? null`, kept for older clients. */
  personId: string | null;
  /** Every person who holds this role, in assignment order. */
  personIds: string[];
}

/** Normalizes modern `personIds` and falls back to legacy `personId`. */
export function projectRolePersonIds(role: {
  personId?: string | null;
  personIds?: readonly string[] | null;
}): string[] {
  const ids: string[] = [];
  const source = Array.isArray(role.personIds)
    ? role.personIds
    : role.personId
      ? [role.personId]
      : [];
  for (const value of source) {
    if (typeof value !== "string") {
      continue;
    }
    const id = value.trim();
    if (id.length > 0 && !ids.includes(id)) {
      ids.push(id);
    }
  }
  if (ids.length === 0 && role.personId) {
    const legacy = role.personId.trim();
    if (legacy.length > 0) {
      ids.push(legacy);
    }
  }
  return ids;
}

export interface ProjectTaskAssignment {
  personId: string | null;
  roleId: string | null;
}

export interface ProjectTask {
  id: string;
  title: string;
  tags: string[];
  timeMinutes: number;
  energy: EnergyLevel;
  /** Calendar date in YYYY-MM-DD form. */
  dueDate: string;
  status: TaskStatus;
  /** ISO timestamp when the task was marked done, otherwise null. */
  completedAt: string | null;
  /** Role this task belongs to, if any. */
  roleId: string | null;
  /** Person responsible for the task, if any. */
  assigneeId: string | null;
  /**
   * Additional people/roles bound to the task beyond the primary
   * `assigneeId`/`roleId`. Absent when the task has a single assignment.
   */
  extraAssignments?: ProjectTaskAssignment[];
  createdAt: string;
  updatedAt: string;
}

export interface Project {
  id: string;
  name: string;
  description: string;
  status: ProjectStatus;
  /** Calendar date in YYYY-MM-DD form. */
  startDate: string;
  /** Calendar date in YYYY-MM-DD form, on or after startDate. */
  dueDate: string;
  roles: ProjectRole[];
  tasks: ProjectTask[];
  createdAt: string;
  updatedAt: string;
}

export interface ProjectDraft {
  name: string;
  description: string;
  status: ProjectStatus;
  startDate: string;
  dueDate: string;
}

export interface ProjectRoleDraft {
  title: string;
  notes: string;
  /** Legacy mirror of `personIds[0] ?? null`, sent for older clients. */
  personId: string | null;
  personIds: string[];
}

export interface ProjectTaskDraft {
  title: string;
  tags: string[];
  timeMinutes: number;
  energy: EnergyLevel;
  dueDate: string;
  status: TaskStatus;
  roleId: string | null;
  assigneeId: string | null;
  /**
   * Extra assignments after the primary `roleId`/`assigneeId`. Present only
   * when the request provided an assignment list.
   */
  extraAssignments?: ProjectTaskAssignment[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function isProjectStatus(value: unknown): value is ProjectStatus {
  return typeof value === "string" && (PROJECT_STATUSES as readonly string[]).includes(value);
}

function readRequiredText(
  value: unknown,
  field: string,
  label: string,
  maxLength: number,
  errors: Record<string, string>,
): string {
  if (typeof value !== "string" || value.trim().length === 0) {
    errors[field] = `${label} is required.`;
    return "";
  }
  const trimmed = value.trim();
  if (trimmed.length > maxLength) {
    errors[field] = `${label} must be ${maxLength} characters or fewer.`;
    return "";
  }
  return trimmed;
}

function readOptionalText(
  value: unknown,
  field: string,
  label: string,
  maxLength: number,
  errors: Record<string, string>,
): string {
  if (value === undefined || value === null) {
    return "";
  }
  if (typeof value !== "string") {
    errors[field] = `${label} must be text.`;
    return "";
  }
  const trimmed = value.trim();
  if (trimmed.length > maxLength) {
    errors[field] = `${label} must be ${maxLength} characters or fewer.`;
    return "";
  }
  return trimmed;
}

function readDate(
  value: unknown,
  field: "startDate" | "dueDate",
  label: string,
  errors: Record<string, string>,
): string {
  if (value === undefined || value === null || value === "") {
    errors[field] = `${label} is required.`;
    return "";
  }
  if (typeof value !== "string" || !isValidDueDate(value.trim())) {
    errors[field] = `${label} must be a real date in YYYY-MM-DD format.`;
    return "";
  }
  return value.trim();
}

function readOptionalId(
  value: unknown,
  field: string,
  label: string,
  errors: Record<string, string>,
): string | null {
  if (value === undefined || value === null || value === "") {
    return null;
  }
  if (typeof value !== "string" || value.trim().length === 0) {
    errors[field] = `${label} must be a Person id.`;
    return null;
  }
  return value.trim();
}

function readProjectStatus(
  value: unknown,
  errors: Record<string, string>,
): ProjectStatus {
  if (value === undefined || value === null || value === "") {
    return "active";
  }
  if (!isProjectStatus(value)) {
    errors.status = "Status must be active, paused, or completed.";
    return "active";
  }
  return value;
}

export function parseProjectDraft(input: unknown): ProjectDraft {
  const source = isRecord(input) ? input : {};
  const errors: Record<string, string> = {};

  const name = readRequiredText(source.name, "name", "Name", PROJECT_NAME_MAX_LENGTH, errors);
  const description = readOptionalText(
    source.description,
    "description",
    "Description",
    PROJECT_DESCRIPTION_MAX_LENGTH,
    errors,
  );
  const status = readProjectStatus(source.status, errors);
  const startDate = readDate(source.startDate, "startDate", "Start date", errors);
  const dueDate = readDate(source.dueDate, "dueDate", "Due date", errors);

  if (
    !errors.startDate &&
    !errors.dueDate &&
    startDate.length > 0 &&
    dueDate.length > 0 &&
    dueDate < startDate
  ) {
    errors.dueDate = "Due date must be on or after the start date.";
  }

  if (Object.keys(errors).length > 0) {
    throw new ValidationError(errors);
  }
  return { name, description, status, startDate, dueDate };
}

function readRolePersonIds(
  source: Record<string, unknown>,
  errors: Record<string, string>,
): string[] {
  const ids: string[] = [];
  if (source.personIds !== undefined && source.personIds !== null) {
    if (!Array.isArray(source.personIds)) {
      errors.personIds = "People must be a list of Person ids.";
    } else {
      let invalid = false;
      for (const entry of source.personIds) {
        if (typeof entry !== "string" || entry.trim().length === 0) {
          invalid = true;
          continue;
        }
        const id = entry.trim();
        if (!ids.includes(id)) {
          ids.push(id);
        }
      }
      if (invalid) {
        errors.personIds = "Each person must be a Person id.";
      }
    }
  }
  const legacy = source.personId;
  if (legacy !== undefined && legacy !== null && legacy !== "") {
    if (typeof legacy !== "string" || legacy.trim().length === 0) {
      errors.personId = "Person must be a Person id.";
    } else {
      const id = legacy.trim();
      const existing = ids.indexOf(id);
      if (existing >= 0) {
        ids.splice(existing, 1);
      }
      ids.unshift(id);
    }
  }
  return ids;
}

export function parseProjectRoleDraft(input: unknown): ProjectRoleDraft {
  const source = isRecord(input) ? input : {};
  const errors: Record<string, string> = {};

  const title = readRequiredText(
    source.title,
    "title",
    "Role title",
    PROJECT_ROLE_TITLE_MAX_LENGTH,
    errors,
  );
  const notes = readOptionalText(
    source.notes,
    "notes",
    "Notes",
    PROJECT_ROLE_NOTES_MAX_LENGTH,
    errors,
  );
  const personIds = readRolePersonIds(source, errors);

  if (Object.keys(errors).length > 0) {
    throw new ValidationError(errors);
  }
  return { title, notes, personId: personIds[0] ?? null, personIds };
}

function readProjectTaskTitle(value: unknown, errors: Record<string, string>): string {
  return readRequiredText(value, "title", "Title", PROJECT_TASK_TITLE_MAX_LENGTH, errors);
}

function readProjectTaskTags(value: unknown, errors: Record<string, string>): string[] {
  return parseTagList(value, errors);
}

function readProjectTaskTime(value: unknown, errors: Record<string, string>): number {
  if (value === undefined || value === null || value === "") {
    errors.timeMinutes = "Time needed is required.";
    return 0;
  }
  if (
    typeof value !== "number" ||
    !Number.isInteger(value) ||
    value < PROJECT_TASK_TIME_MINUTES_MIN ||
    value > PROJECT_TASK_TIME_MINUTES_MAX
  ) {
    errors.timeMinutes = `Time needed must be a whole number of minutes from ${PROJECT_TASK_TIME_MINUTES_MIN} to ${PROJECT_TASK_TIME_MINUTES_MAX}.`;
    return 0;
  }
  return value;
}

function readProjectTaskEnergy(
  value: unknown,
  errors: Record<string, string>,
): EnergyLevel {
  if (value === undefined || value === null || value === "") {
    errors.energy = "Energy needed is required.";
    return "medium";
  }
  if (!isEnergyLevel(value)) {
    errors.energy = "Energy needed must be low, medium, or high.";
    return "medium";
  }
  return value;
}

function readProjectTaskDueDate(value: unknown, errors: Record<string, string>): string {
  if (value === undefined || value === null || value === "") {
    errors.dueDate = "Due date is required.";
    return "";
  }
  if (typeof value !== "string" || !isValidDueDate(value.trim())) {
    errors.dueDate = "Due date must be a real date in YYYY-MM-DD format.";
    return "";
  }
  return value.trim();
}

function readProjectTaskStatus(value: unknown, errors: Record<string, string>): TaskStatus {
  if (value === undefined || value === null || value === "") {
    return "open";
  }
  if (!isTaskStatus(value)) {
    errors.status = "Status must be open or done.";
    return "open";
  }
  return value;
}

function readAssignmentId(
  value: unknown,
  field: string,
  label: string,
  errors: Record<string, string>,
): string | null {
  if (value === undefined || value === null || value === "") {
    return null;
  }
  if (typeof value !== "string" || value.trim().length === 0) {
    errors[field] = `${label} must be text.`;
    return null;
  }
  return value.trim();
}

function readAssignmentList(
  value: unknown,
  field: string,
  errors: Record<string, string>,
): ProjectTaskAssignment[] {
  if (!Array.isArray(value)) {
    errors[field] = "Assignments must be a list.";
    return [];
  }
  const assignments: ProjectTaskAssignment[] = [];
  for (const entry of value) {
    if (!isRecord(entry)) {
      errors[field] = "Each assignment must be an object with personId and roleId.";
      continue;
    }
    const personId = readAssignmentId(entry.personId, field, "Person", errors);
    const roleId = readAssignmentId(entry.roleId, field, "Role", errors);
    if (personId === null && roleId === null) {
      continue;
    }
    const duplicate = assignments.some((existing) =>
      personId !== null
        ? existing.personId === personId
        : existing.personId === null && existing.roleId === roleId,
    );
    if (!duplicate) {
      assignments.push({ personId, roleId });
    }
  }
  return assignments;
}

export function parseProjectTaskDraft(input: unknown): ProjectTaskDraft {
  const source = isRecord(input) ? input : {};
  const errors: Record<string, string> = {};

  const title = readProjectTaskTitle(source.title, errors);
  const tags = readProjectTaskTags(source.tags, errors);
  const timeMinutes = readProjectTaskTime(source.timeMinutes, errors);
  const energy = readProjectTaskEnergy(source.energy, errors);
  const dueDate = readProjectTaskDueDate(source.dueDate, errors);
  const status = readProjectTaskStatus(source.status, errors);

  let roleId: string | null;
  let assigneeId: string | null;
  let extraAssignments: ProjectTaskAssignment[] | undefined;
  let extraProvided = false;

  if (source.assignees !== undefined) {
    const assignments = readAssignmentList(source.assignees, "assignees", errors);
    const [primary, ...rest] = assignments;
    roleId = primary?.roleId ?? null;
    assigneeId = primary?.personId ?? null;
    extraAssignments = rest;
    extraProvided = true;
  } else {
    roleId = readOptionalId(source.roleId, "roleId", "Role", errors);
    assigneeId = readOptionalId(source.assigneeId, "assigneeId", "Assignee", errors);
    if (source.extraAssignments !== undefined) {
      extraAssignments = readAssignmentList(
        source.extraAssignments,
        "extraAssignments",
        errors,
      );
      extraProvided = true;
    }
    if (
      roleId === null &&
      assigneeId === null &&
      extraAssignments &&
      extraAssignments.length > 0
    ) {
      const [primary, ...rest] = extraAssignments;
      roleId = primary.roleId;
      assigneeId = primary.personId;
      extraAssignments = rest;
    }
  }

  if (Object.keys(errors).length > 0) {
    throw new ValidationError(errors);
  }
  const draft: ProjectTaskDraft = {
    title,
    tags,
    timeMinutes,
    energy,
    dueDate,
    status,
    roleId,
    assigneeId,
  };
  if (extraProvided) {
    draft.extraAssignments = extraAssignments ?? [];
  }
  return draft;
}

/** Primary assignment first, then any extra assignments, deduplicated. */
export function projectTaskAssignments(
  task: Pick<ProjectTask, "roleId" | "assigneeId" | "extraAssignments">,
): ProjectTaskAssignment[] {
  const source: ProjectTaskAssignment[] = [];
  if (task.roleId !== null || task.assigneeId !== null) {
    source.push({ personId: task.assigneeId, roleId: task.roleId });
  }
  if (task.extraAssignments) {
    source.push(...task.extraAssignments);
  }
  const assignments: ProjectTaskAssignment[] = [];
  const seenPeople = new Set<string>();
  const seenRoles = new Set<string>();
  for (const entry of source) {
    if (entry.personId === null && entry.roleId === null) {
      continue;
    }
    if (entry.personId !== null) {
      if (seenPeople.has(entry.personId)) {
        continue;
      }
      seenPeople.add(entry.personId);
    } else if (entry.roleId !== null) {
      if (seenRoles.has(entry.roleId)) {
        continue;
      }
      seenRoles.add(entry.roleId);
    }
    assignments.push({ personId: entry.personId, roleId: entry.roleId });
  }
  return assignments;
}

/** Active projects first, then soonest due date, then name. */
export function compareProjects(a: Project, b: Project): number {
  const rank: Record<ProjectStatus, number> = { active: 0, paused: 1, completed: 2 };
  const status = rank[a.status] - rank[b.status];
  if (status !== 0) {
    return status;
  }
  const due = a.dueDate.localeCompare(b.dueDate);
  if (due !== 0) {
    return due;
  }
  return a.name.localeCompare(b.name, undefined, { sensitivity: "base" });
}

export interface ProjectTaskEntry {
  id: string;
  projectId: string;
  projectName: string;
  task: ProjectTask;
}

/** Flattens every project's tasks, for cross-project summaries. */
export function projectTaskEntries(projects: readonly Project[]): ProjectTaskEntry[] {
  const entries: ProjectTaskEntry[] = [];
  for (const project of projects) {
    for (const task of project.tasks) {
      entries.push({
        id: task.id,
        projectId: project.id,
        projectName: project.name,
        task,
      });
    }
  }
  return entries;
}

/** Counts the distinct people holding a role or owning a task on a project. */
export function projectPeopleCount(project: Project): number {
  const people = new Set<string>();
  for (const role of project.roles) {
    for (const personId of projectRolePersonIds(role)) {
      people.add(personId);
    }
  }
  for (const task of project.tasks) {
    for (const assignment of projectTaskAssignments(task)) {
      if (assignment.personId) {
        people.add(assignment.personId);
      }
    }
  }
  return people.size;
}

export function projectProgress(project: Project): number {
  if (project.tasks.length === 0) {
    return 0;
  }
  const done = project.tasks.filter((task) => task.status === "done").length;
  return Math.round((done / project.tasks.length) * 100);
}
