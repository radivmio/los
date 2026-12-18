import type {
  Project,
  ProjectDraft,
  ProjectRoleDraft,
  ProjectTaskDraft,
} from "../domain/project";
import { request } from "./api-client";

export { ApiError } from "./api-client";

function projectUrl(id: string): string {
  return `/api/projects/${encodeURIComponent(id)}`;
}

function roleUrl(projectId: string, roleId: string): string {
  return `${projectUrl(projectId)}/roles/${encodeURIComponent(roleId)}`;
}

function taskUrl(projectId: string, taskId: string): string {
  return `${projectUrl(projectId)}/tasks/${encodeURIComponent(taskId)}`;
}

export async function createProjectRequest(input: ProjectDraft): Promise<Project> {
  const body = await request<{ project: Project }>("/api/projects", {
    method: "POST",
    body: JSON.stringify(input),
  });
  return body.project;
}

export async function updateProjectRequest(
  id: string,
  input: ProjectDraft,
): Promise<Project> {
  const body = await request<{ project: Project }>(projectUrl(id), {
    method: "PATCH",
    body: JSON.stringify(input),
  });
  return body.project;
}

export async function deleteProjectRequest(id: string): Promise<void> {
  await request<void>(projectUrl(id), { method: "DELETE" });
}

export async function addProjectRoleRequest(
  projectId: string,
  input: ProjectRoleDraft,
): Promise<Project> {
  const body = await request<{ project: Project }>(`${projectUrl(projectId)}/roles`, {
    method: "POST",
    body: JSON.stringify(input),
  });
  return body.project;
}

export async function updateProjectRoleRequest(
  projectId: string,
  roleId: string,
  input: ProjectRoleDraft,
): Promise<Project> {
  const body = await request<{ project: Project }>(roleUrl(projectId, roleId), {
    method: "PATCH",
    body: JSON.stringify(input),
  });
  return body.project;
}

export async function removeProjectRoleRequest(
  projectId: string,
  roleId: string,
): Promise<Project> {
  const body = await request<{ project: Project }>(roleUrl(projectId, roleId), {
    method: "DELETE",
  });
  return body.project;
}

export interface AddProjectTaskInput extends ProjectTaskDraft {
  /** When set, the inbox task with this id is moved onto the project. */
  fromTaskId?: string;
}

export async function addProjectTaskRequest(
  projectId: string,
  input: AddProjectTaskInput,
): Promise<Project> {
  const body = await request<{ project: Project }>(`${projectUrl(projectId)}/tasks`, {
    method: "POST",
    body: JSON.stringify(input),
  });
  return body.project;
}

export async function updateProjectTaskRequest(
  projectId: string,
  taskId: string,
  input: ProjectTaskDraft,
): Promise<Project> {
  const body = await request<{ project: Project }>(taskUrl(projectId, taskId), {
    method: "PATCH",
    body: JSON.stringify(input),
  });
  return body.project;
}

export async function removeProjectTaskRequest(
  projectId: string,
  taskId: string,
): Promise<Project> {
  const body = await request<{ project: Project }>(taskUrl(projectId, taskId), {
    method: "DELETE",
  });
  return body.project;
}
