import Link from "next/link";
import {
  PROJECT_STATUS_LABELS,
  projectPeopleCount,
  projectProgress,
  type Project,
} from "@/lib/domain/project";
import { formatDate } from "@/lib/format";

/** Project summary card shared by the Projects list and the Home dashboard. */
export function ProjectCard({ project }: { project: Project }) {
  const openTasks = project.tasks.filter((task) => task.status === "open").length;
  const doneTasks = project.tasks.length - openTasks;
  const progress = projectProgress(project);
  const peopleCount = projectPeopleCount(project);

  return (
    <li className="card project-card">
      <Link href={`/projects/${project.id}`} className="project-card__link">
        <div className="project-card__top">
          <h3 className="project-card__name">{project.name}</h3>
          <span className={`project-status project-status--${project.status}`}>
            {PROJECT_STATUS_LABELS[project.status]}
          </span>
        </div>

        {project.description.length > 0 && (
          <p className="project-card__description">{project.description}</p>
        )}

        <p className="project-card__dates">
          {formatDate(project.startDate)} → {formatDate(project.dueDate)}
        </p>

        <dl className="project-card__stats">
          <div className="project-card__stat">
            <dt>Roles</dt>
            <dd>{project.roles.length}</dd>
          </div>
          <div className="project-card__stat">
            <dt>People</dt>
            <dd>{peopleCount}</dd>
          </div>
          <div className="project-card__stat">
            <dt>Tasks</dt>
            <dd>
              {doneTasks}/{project.tasks.length}
            </dd>
          </div>
        </dl>

        <div
          className="project-card__progress"
          role="progressbar"
          aria-label={`${project.name} task progress`}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={progress}
        >
          <span
            className="project-card__progress-fill"
            style={{ width: `${progress}%` }}
          />
        </div>
        <p className="project-card__footer">
          {openTasks === 0
            ? project.tasks.length === 0
              ? "No tasks yet"
              : "All tasks done"
            : `${openTasks} open ${openTasks === 1 ? "task" : "tasks"}`}
          <span className="project-card__chevron" aria-hidden="true">
            →
          </span>
        </p>
      </Link>
    </li>
  );
}
