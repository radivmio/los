import { randomUUID } from "node:crypto";
import type { PeopleRepository } from "../data/people-repository";
import { getPeopleRepository } from "../data/people-store";
import type { ProjectRepository } from "../data/projects-repository";
import { getProjectRepository } from "../data/projects-store";
import type { TaskRepository } from "../data/tasks-repository";
import { getTaskRepository } from "../data/tasks-store";
import { NotFoundError, ValidationError } from "../domain/errors";
import type { Task } from "../domain/task";
import {
  compareProjects,
  parseProjectDraft,
  parseProjectRoleDraft,
  parseProjectTaskDraft,
  projectTaskAssignments,
  type Project,
  type ProjectRole,
  type ProjectTask,
  type ProjectTaskAssignment,
  type ProjectTaskDraft,
} from "../domain/project";

export async function listProjects(
  repository: ProjectRepository = getProjectRepository(),
): Promise<Project[]> {
  const projects = await repository.list();
  return [...projects].sort(compareProjects);
}

export async function findProject(
  id: string,
  repository: ProjectRepository = getProjectRepository(),
): Promise<Project | null> {
  return repository.get(id);
}

export async function getProject(
  id: string,
  repository: ProjectRepository = getProjectRepository(),
): Promise<Project> {
  const project = await repository.get(id);
  if (!project) {
    throw new NotFoundError("Project not found.");
  }
  return project;
}

export async function createProject(
  input: unknown,
  now: Date = new Date(),
  repository: ProjectRepository = getProjectRepository(),
): Promise<Project> {
  const draft = parseProjectDraft(input);
  const timestamp = now.toISOString();
  const project: Project = {
    id: randomUUID(),
    name: draft.name,
    description: draft.description,
    status: draft.status,
    startDate: draft.startDate,
    dueDate: draft.dueDate,
    roles: [],
    tasks: [],
    createdAt: timestamp,
    updatedAt: timestamp,
  };
  return repository.insert(project);
}

export async function updateProject(
  id: string,
  input: unknown,
  now: Date = new Date(),
  repository: ProjectRepository = getProjectRepository(),
): Promise<Project> {
  const draft = parseProjectDraft(input);
  const timestamp = now.toISOString();
  const updated = await repository.update(id, (project) => ({
    ...project,
    name: draft.name,
    description: draft.description,
    status: draft.status,
    startDate: draft.startDate,
    dueDate: draft.dueDate,
    updatedAt: timestamp,
  }));
  if (!updated) {
    throw new NotFoundError("Project not found.");
  }
  return updated;
}

export async function deleteProject(
  id: string,
  repository: ProjectRepository = getProjectRepository(),
): Promise<void> {
  const removed = await repository.remove(id);
  if (!removed) {
    throw new NotFoundError("Project not found.");
  }
}

async function assertPersonExists(
  personId: string | null,
  peopleRepository: PeopleRepository,
  field: string,
  errors: Record<string, string>,
): Promise<void> {
  if (personId === null) {
    return;
  }
  const person = await peopleRepository.get(personId);
  if (!person) {
    errors[field] = "Choose a person from People.";
  }
}

async function assertPeopleExist(
  personIds: readonly string[],
  peopleRepository: PeopleRepository,
  field: string,
  errors: Record<string, string>,
): Promise<void> {
  for (const personId of personIds) {
    const person = await peopleRepository.get(personId);
    if (!person) {
      errors[field] = "Choose people from People.";
      return;
    }
  }
}

function roleTitleTaken(project: Project, title: string, exceptRoleId?: string): boolean {
  const needle = title.toLowerCase();
  return project.roles.some(
    (role) => role.id !== exceptRoleId && role.title.toLowerCase() === needle,
  );
}

function draftAssignments(draft: ProjectTaskDraft): ProjectTaskAssignment[] {
  return projectTaskAssignments({
    roleId: draft.roleId,
    assigneeId: draft.assigneeId,
    extraAssignments: draft.extraAssignments,
  });
}

function applyDraftAssignments(task: ProjectTask, draft: ProjectTaskDraft): ProjectTask {
  const next: ProjectTask = { ...task, roleId: draft.roleId, assigneeId: draft.assigneeId };
  if (draft.extraAssignments !== undefined) {
    const [primary, ...extras] = draftAssignments(draft);
    next.roleId = primary?.roleId ?? null;
    next.assigneeId = primary?.personId ?? null;
    if (extras.length > 0) {
      next.extraAssignments = extras;
    } else {
      delete next.extraAssignments;
    }
  }
  return next;
}

function withoutRole(task: ProjectTask, roleId: string): ProjectTask {
  const assignments = projectTaskAssignments(task)
    .map((entry) => (entry.roleId === roleId ? { ...entry, roleId: null } : entry))
    .filter((entry) => entry.personId !== null || entry.roleId !== null);
  const [primary, ...extras] = assignments;
  const next: ProjectTask = {
    ...task,
    roleId: primary?.roleId ?? null,
    assigneeId: primary?.personId ?? null,
  };
  if (extras.length > 0) {
    next.extraAssignments = extras;
  } else {
    delete next.extraAssignments;
  }
  return next;
}

async function validateTaskAssignments(
  project: Project,
  draft: ProjectTaskDraft,
  peopleRepository: PeopleRepository,
): Promise<void> {
  const errors: Record<string, string> = {};
  const roleExists = (roleId: string) => project.roles.some((role) => role.id === roleId);
  if (draft.roleId !== null && !roleExists(draft.roleId)) {
    errors.roleId = "Choose a role from this project.";
  }
  await assertPersonExists(draft.assigneeId, peopleRepository, "assigneeId", errors);
  for (const entry of draft.extraAssignments ?? []) {
    if (entry.roleId !== null && !roleExists(entry.roleId)) {
      errors.assignees ??= "Choose roles from this project.";
    }
    if (entry.personId !== null) {
      const person = await peopleRepository.get(entry.personId);
      if (!person) {
        errors.assignees ??= "Choose people from People.";
      }
    }
  }
  if (Object.keys(errors).length > 0) {
    throw new ValidationError(errors);
  }
}

export async function addProjectRole(
  projectId: string,
  input: unknown,
  now: Date = new Date(),
  repository: ProjectRepository = getProjectRepository(),
  peopleRepository: PeopleRepository = getPeopleRepository(),
): Promise<Project> {
  const project = await getProject(projectId, repository);
  const draft = parseProjectRoleDraft(input);
  const errors: Record<string, string> = {};
  if (roleTitleTaken(project, draft.title)) {
    errors.title = "A role with this title already exists on the project.";
  }
  await assertPeopleExist(draft.personIds, peopleRepository, "personIds", errors);
  if (Object.keys(errors).length > 0) {
    throw new ValidationError(errors);
  }

  const role: ProjectRole = {
    id: randomUUID(),
    title: draft.title,
    notes: draft.notes,
    personId: draft.personIds[0] ?? null,
    personIds: [...draft.personIds],
  };
  const updated = await repository.update(projectId, (current) => ({
    ...current,
    roles: [...current.roles, role],
    updatedAt: now.toISOString(),
  }));
  if (!updated) {
    throw new NotFoundError("Project not found.");
  }
  return updated;
}

export async function updateProjectRole(
  projectId: string,
  roleId: string,
  input: unknown,
  now: Date = new Date(),
  repository: ProjectRepository = getProjectRepository(),
  peopleRepository: PeopleRepository = getPeopleRepository(),
): Promise<Project> {
  const project = await getProject(projectId, repository);
  if (!project.roles.some((role) => role.id === roleId)) {
    throw new NotFoundError("Project role not found.");
  }
  const draft = parseProjectRoleDraft(input);
  const errors: Record<string, string> = {};
  if (roleTitleTaken(project, draft.title, roleId)) {
    errors.title = "A role with this title already exists on the project.";
  }
  await assertPeopleExist(draft.personIds, peopleRepository, "personIds", errors);
  if (Object.keys(errors).length > 0) {
    throw new ValidationError(errors);
  }

  const updated = await repository.update(projectId, (current) => ({
    ...current,
    roles: current.roles.map((role) =>
      role.id === roleId
        ? {
            ...role,
            title: draft.title,
            notes: draft.notes,
            personId: draft.personIds[0] ?? null,
            personIds: [...draft.personIds],
          }
        : role,
    ),
    updatedAt: now.toISOString(),
  }));
  if (!updated) {
    throw new NotFoundError("Project not found.");
  }
  return updated;
}

export async function removeProjectRole(
  projectId: string,
  roleId: string,
  now: Date = new Date(),
  repository: ProjectRepository = getProjectRepository(),
): Promise<Project> {
  const project = await getProject(projectId, repository);
  if (!project.roles.some((role) => role.id === roleId)) {
    throw new NotFoundError("Project role not found.");
  }
  const updated = await repository.update(projectId, (current) => ({
    ...current,
    roles: current.roles.filter((role) => role.id !== roleId),
    tasks: current.tasks.map((task) =>
      task.roleId === roleId ||
      task.extraAssignments?.some((entry) => entry.roleId === roleId)
        ? withoutRole(task, roleId)
        : task,
    ),
    updatedAt: now.toISOString(),
  }));
  if (!updated) {
    throw new NotFoundError("Project not found.");
  }
  return updated;
}

function readSourceTaskId(input: unknown): string | null {
  if (typeof input !== "object" || input === null || !("fromTaskId" in input)) {
    return null;
  }
  const value = (input as { fromTaskId?: unknown }).fromTaskId;
  if (value === undefined || value === null || value === "") {
    return null;
  }
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new ValidationError({ fromTaskId: "Task id must be text." });
  }
  return value.trim();
}

export async function addProjectTask(
  projectId: string,
  input: unknown,
  now: Date = new Date(),
  repository: ProjectRepository = getProjectRepository(),
  peopleRepository: PeopleRepository = getPeopleRepository(),
  taskRepository?: TaskRepository,
): Promise<Project> {
  const project = await getProject(projectId, repository);
  const draft = parseProjectTaskDraft(input);
  await validateTaskAssignments(project, draft, peopleRepository);

  const sourceTaskId = readSourceTaskId(input);
  let sourceTask: Task | null = null;
  let inboxTasks: TaskRepository | null = null;
  if (sourceTaskId !== null) {
    if (project.tasks.some((task) => task.id === sourceTaskId)) {
      throw new ValidationError({
        fromTaskId: "This task is already on the project.",
      });
    }
    inboxTasks = taskRepository ?? getTaskRepository();
    sourceTask = await inboxTasks.get(sourceTaskId);
    if (!sourceTask) {
      throw new NotFoundError("Task not found.");
    }
  }

  const timestamp = now.toISOString();
  let completedAt: string | null = null;
  if (draft.status === "done") {
    completedAt =
      sourceTask?.status === "done" && sourceTask.completedAt
        ? sourceTask.completedAt
        : timestamp;
  }
  const [primaryAssignment, ...extraAssignments] = draftAssignments(draft);
  const task: ProjectTask = {
    id: sourceTask?.id ?? randomUUID(),
    title: draft.title,
    tags: [...draft.tags],
    timeMinutes: draft.timeMinutes,
    energy: draft.energy,
    dueDate: draft.dueDate,
    status: draft.status,
    completedAt,
    roleId: primaryAssignment?.roleId ?? null,
    assigneeId: primaryAssignment?.personId ?? null,
    ...(extraAssignments.length > 0 ? { extraAssignments } : {}),
    createdAt: sourceTask?.createdAt ?? timestamp,
    updatedAt: timestamp,
  };
  const updated = await repository.update(projectId, (current) => ({
    ...current,
    tasks: [...current.tasks, task],
    updatedAt: timestamp,
  }));
  if (!updated) {
    throw new NotFoundError("Project not found.");
  }
  if (sourceTaskId !== null && inboxTasks !== null) {
    await inboxTasks.remove(sourceTaskId);
  }
  return updated;
}

export async function updateProjectTask(
  projectId: string,
  taskId: string,
  input: unknown,
  now: Date = new Date(),
  repository: ProjectRepository = getProjectRepository(),
  peopleRepository: PeopleRepository = getPeopleRepository(),
): Promise<Project> {
  const project = await getProject(projectId, repository);
  if (!project.tasks.some((task) => task.id === taskId)) {
    throw new NotFoundError("Project task not found.");
  }
  const draft = parseProjectTaskDraft(input);
  await validateTaskAssignments(project, draft, peopleRepository);

  const timestamp = now.toISOString();
  const updated = await repository.update(projectId, (current) => ({
    ...current,
    tasks: current.tasks.map((task) => {
      if (task.id !== taskId) {
        return task;
      }
      let completedAt: string | null = null;
      if (draft.status === "done") {
        completedAt =
          task.status === "done" && task.completedAt ? task.completedAt : timestamp;
      }
      const base: ProjectTask = {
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
      return applyDraftAssignments(base, draft);
    }),
    updatedAt: timestamp,
  }));
  if (!updated) {
    throw new NotFoundError("Project not found.");
  }
  return updated;
}

export async function removeProjectTask(
  projectId: string,
  taskId: string,
  now: Date = new Date(),
  repository: ProjectRepository = getProjectRepository(),
): Promise<Project> {
  const project = await getProject(projectId, repository);
  if (!project.tasks.some((task) => task.id === taskId)) {
    throw new NotFoundError("Project task not found.");
  }
  const updated = await repository.update(projectId, (current) => ({
    ...current,
    tasks: current.tasks.filter((task) => task.id !== taskId),
    updatedAt: now.toISOString(),
  }));
  if (!updated) {
    throw new NotFoundError("Project not found.");
  }
  return updated;
}
