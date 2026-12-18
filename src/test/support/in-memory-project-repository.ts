import type { ProjectRepository } from "@/lib/data/projects-repository";
import type { Project } from "@/lib/domain/project";

function cloneProject(project: Project): Project {
  return {
    ...project,
    roles: project.roles.map((role) => ({ ...role })),
    tasks: project.tasks.map((task) => ({
      ...task,
      tags: [...task.tags],
      ...(task.extraAssignments
        ? { extraAssignments: task.extraAssignments.map((entry) => ({ ...entry })) }
        : {}),
    })),
  };
}

/** In-memory ProjectRepository used by service and API route tests. */
export function createInMemoryProjectRepository(
  seed: Project[] = [],
): ProjectRepository {
  const projects = new Map<string, Project>(
    seed.map((project) => [project.id, cloneProject(project)]),
  );

  return {
    async list() {
      return Array.from(projects.values(), cloneProject);
    },
    async get(id) {
      const project = projects.get(id);
      return project ? cloneProject(project) : null;
    },
    async insert(project) {
      projects.set(project.id, cloneProject(project));
      return cloneProject(project);
    },
    async update(id, update) {
      const current = projects.get(id);
      if (!current) {
        return null;
      }
      const next = update(cloneProject(current));
      projects.set(id, cloneProject(next));
      return cloneProject(next);
    },
    async remove(id) {
      return projects.delete(id);
    },
  };
}
