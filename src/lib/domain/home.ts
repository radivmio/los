import { compareProjects, type Project } from "./project";
import { compareSitesByVisits, type Site } from "./site";
import { compareTasksByDueDate, type Task } from "./task";

export const HOME_TOP_SHORTCUTS_LIMIT = 5;
export const HOME_PROJECTS_LIMIT = 4;

/** The most-used shortcuts for the homepage, capped to keep the panel scannable. */
export function topVisitedSites(
  sites: readonly Site[],
  limit: number = HOME_TOP_SHORTCUTS_LIMIT,
): Site[] {
  if (!Number.isInteger(limit) || limit <= 0) {
    return [];
  }
  return [...sites].sort(compareSitesByVisits).slice(0, limit);
}

/** Projects for the homepage, active first, capped to keep the panel scannable. */
export function homeProjects(
  projects: readonly Project[],
  limit: number = HOME_PROJECTS_LIMIT,
): Project[] {
  if (!Number.isInteger(limit) || limit <= 0) {
    return [];
  }
  return [...projects].sort(compareProjects).slice(0, limit);
}

/** Tasks due on a date, open ones first, then inbox due-date order. */
export function tasksDueOn(tasks: readonly Task[], dateKey: string): Task[] {
  return tasks
    .filter((task) => task.dueDate === dateKey)
    .sort((a, b) => {
      if (a.status !== b.status) {
        return a.status === "open" ? -1 : 1;
      }
      return compareTasksByDueDate(a, b);
    });
}
