"use client";

import Link from "next/link";
import { useMemo, useRef, useState, type FormEvent } from "react";
import { ApiError, createProjectRequest } from "@/lib/client/projects-api";
import { ValidationError } from "@/lib/domain/errors";
import {
  PROJECT_DESCRIPTION_MAX_LENGTH,
  PROJECT_NAME_MAX_LENGTH,
  PROJECT_STATUSES,
  PROJECT_STATUS_LABELS,
  compareProjects,
  parseProjectDraft,
  projectPeopleCount,
  projectProgress,
  type Project,
  type ProjectStatus,
} from "@/lib/domain/project";
import { formatDate } from "@/lib/format";

interface ProjectsClientProps {
  initialProjects: Project[];
  todayKey: string;
}

function sortProjects(projects: Project[]): Project[] {
  return [...projects].sort(compareProjects);
}

export function ProjectsClient({ initialProjects, todayKey }: ProjectsClientProps) {
  const [projects, setProjects] = useState<Project[]>(() => sortProjects(initialProjects));
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [status, setStatus] = useState<ProjectStatus>("active");
  const [startDate, setStartDate] = useState(todayKey);
  const [dueDate, setDueDate] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [query, setQuery] = useState("");
  const nameInputRef = useRef<HTMLInputElement>(null);

  const activeCount = projects.filter((project) => project.status === "active").length;
  const openTaskCount = projects.reduce(
    (count, project) => count + project.tasks.filter((task) => task.status === "open").length,
    0,
  );

  const filteredProjects = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (needle.length === 0) {
      return projects;
    }
    return projects.filter(
      (project) =>
        project.name.toLowerCase().includes(needle) ||
        project.description.toLowerCase().includes(needle),
    );
  }, [projects, query]);

  function clearFieldError(field: string) {
    setFieldErrors((previous) => {
      if (!(field in previous)) {
        return previous;
      }
      const next = { ...previous };
      delete next[field];
      return next;
    });
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) {
      return;
    }
    setFormError(null);
    setStatusMessage(null);

    let draft;
    try {
      draft = parseProjectDraft({ name, description, status, startDate, dueDate });
    } catch (error) {
      if (error instanceof ValidationError) {
        setFieldErrors(error.fields);
        return;
      }
      throw error;
    }

    setSubmitting(true);
    try {
      const project = await createProjectRequest(draft);
      setProjects((previous) => sortProjects([...previous, project]));
      setName("");
      setDescription("");
      setStatus("active");
      setStartDate(todayKey);
      setDueDate("");
      setFieldErrors({});
      setStatusMessage(`${project.name} created.`);
      nameInputRef.current?.focus();
    } catch (error) {
      if (error instanceof ApiError) {
        setFieldErrors(error.fields);
        if (Object.keys(error.fields).length === 0) {
          setFormError(error.message);
        }
      } else {
        setFormError("Could not create this project. Try again.");
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="page">
      <header className="page-header">
        <div className="page-header__text">
          <p className="eyebrow">Projects</p>
          <h1>Projects</h1>
          <p className="page-subtitle">
            Give each project its own roles, people, tasks, and calendar. Assign the work
            to the people who own it.
          </p>
        </div>
        <div className="stat-strip" aria-label="Projects summary">
          <div className="stat">
            <span className="stat__value">{projects.length}</span>
            <span className="stat__label">
              {projects.length === 1 ? "project" : "projects"}
            </span>
          </div>
          <div className="stat">
            <span className="stat__value">{activeCount}</span>
            <span className="stat__label">active</span>
          </div>
          <div className="stat">
            <span className="stat__value">{openTaskCount}</span>
            <span className="stat__label">open tasks</span>
          </div>
        </div>
      </header>

      <div className="projects-layout">
        <section className="card add-card" aria-labelledby="add-project-heading">
          <p className="eyebrow">New project</p>
          <h2 id="add-project-heading">Start a project</h2>
          <p className="card-subtitle">
            Name it and choose its window. Roles and tasks come next on the project
            page.
          </p>

          <form onSubmit={handleSubmit} noValidate className="form-stack">
            <div className="field">
              <label htmlFor="project-name">Name</label>
              <input
                id="project-name"
                ref={nameInputRef}
                name="name"
                type="text"
                value={name}
                onChange={(event) => {
                  setName(event.target.value);
                  clearFieldError("name");
                  setStatusMessage(null);
                }}
                placeholder="e.g. Website relaunch"
                autoComplete="off"
                maxLength={PROJECT_NAME_MAX_LENGTH}
                aria-invalid={Boolean(fieldErrors.name)}
                aria-describedby={fieldErrors.name ? "project-name-error" : undefined}
              />
              {fieldErrors.name && (
                <p className="field-error" id="project-name-error">
                  {fieldErrors.name}
                </p>
              )}
            </div>

            <div className="field">
              <label htmlFor="project-description">
                Description <span className="field__optional">optional</span>
              </label>
              <textarea
                id="project-description"
                name="description"
                value={description}
                onChange={(event) => {
                  setDescription(event.target.value);
                  clearFieldError("description");
                  setStatusMessage(null);
                }}
                placeholder="What is this project for?"
                maxLength={PROJECT_DESCRIPTION_MAX_LENGTH}
                aria-invalid={Boolean(fieldErrors.description)}
                aria-describedby={
                  fieldErrors.description ? "project-description-error" : undefined
                }
              />
              {fieldErrors.description && (
                <p className="field-error" id="project-description-error">
                  {fieldErrors.description}
                </p>
              )}
            </div>

            <div className="field">
              <label htmlFor="project-status">Status</label>
              <select
                id="project-status"
                name="status"
                value={status}
                onChange={(event) => {
                  setStatus(event.target.value as ProjectStatus);
                  clearFieldError("status");
                  setStatusMessage(null);
                }}
                aria-invalid={Boolean(fieldErrors.status)}
                aria-describedby={fieldErrors.status ? "project-status-error" : undefined}
              >
                {PROJECT_STATUSES.map((entry) => (
                  <option key={entry} value={entry}>
                    {PROJECT_STATUS_LABELS[entry]}
                  </option>
                ))}
              </select>
              {fieldErrors.status && (
                <p className="field-error" id="project-status-error">
                  {fieldErrors.status}
                </p>
              )}
            </div>

            <div className="form-row">
              <div className="field">
                <label htmlFor="project-start-date">Start date</label>
                <input
                  id="project-start-date"
                  name="startDate"
                  type="date"
                  autoComplete="off"
                  value={startDate}
                  onChange={(event) => {
                    setStartDate(event.target.value);
                    clearFieldError("startDate");
                    clearFieldError("dueDate");
                    setStatusMessage(null);
                  }}
                  aria-invalid={Boolean(fieldErrors.startDate)}
                  aria-describedby={
                    fieldErrors.startDate ? "project-start-date-error" : undefined
                  }
                />
                {fieldErrors.startDate && (
                  <p className="field-error" id="project-start-date-error">
                    {fieldErrors.startDate}
                  </p>
                )}
              </div>

              <div className="field">
                <label htmlFor="project-due-date">Due date</label>
                <input
                  id="project-due-date"
                  name="dueDate"
                  type="date"
                  autoComplete="off"
                  value={dueDate}
                  onChange={(event) => {
                    setDueDate(event.target.value);
                    clearFieldError("dueDate");
                    setStatusMessage(null);
                  }}
                  aria-invalid={Boolean(fieldErrors.dueDate)}
                  aria-describedby={fieldErrors.dueDate ? "project-due-date-error" : undefined}
                />
                {fieldErrors.dueDate && (
                  <p className="field-error" id="project-due-date-error">
                    {fieldErrors.dueDate}
                  </p>
                )}
              </div>
            </div>

            {formError && (
              <p className="form-alert" role="alert">
                {formError}
              </p>
            )}

            <button type="submit" className="btn btn-primary btn-block" disabled={submitting}>
              {submitting ? "Creating…" : "Create project"}
            </button>
            <p className="form-status" role="status" aria-live="polite">
              {statusMessage}
            </p>
          </form>
        </section>

        <section className="roster" aria-labelledby="projects-heading">
          <div className="roster__head">
            <h2 id="projects-heading">Your projects</h2>
            {projects.length > 0 && (
              <div className="search">
                <label htmlFor="projects-search" className="sr-only">
                  Search projects
                </label>
                <input
                  id="projects-search"
                  name="project-search"
                  type="search"
                  autoComplete="off"
                  placeholder="Search name or description"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                />
              </div>
            )}
          </div>

          {projects.length === 0 ? (
            <div className="card empty">
              <p className="empty__title">No projects yet</p>
              <p className="empty__text">
                Create your first project with a name and date window, then add roles,
                assign people, and start scheduling tasks on its calendar.
              </p>
            </div>
          ) : filteredProjects.length === 0 ? (
            <div className="card empty">
              <p className="empty__title">No matches for “{query.trim()}”</p>
              <p className="empty__text">Try a different project name or description.</p>
              <button type="button" className="btn btn-ghost" onClick={() => setQuery("")}>
                Clear search
              </button>
            </div>
          ) : (
            <ul className="projects-grid" aria-label="Projects">
              {filteredProjects.map((project) => {
                const openTasks = project.tasks.filter((task) => task.status === "open").length;
                const doneTasks = project.tasks.length - openTasks;
                const progress = projectProgress(project);
                const peopleCount = projectPeopleCount(project);
                return (
                  <li key={project.id} className="card project-card">
                    <Link href={`/projects/${project.id}`} className="project-card__link">
                      <div className="project-card__top">
                        <h3 className="project-card__name">{project.name}</h3>
                        <span
                          className={`project-status project-status--${project.status}`}
                        >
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
              })}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
