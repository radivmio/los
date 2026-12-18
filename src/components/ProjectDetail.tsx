"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { ApiError, deleteProjectRequest, updateProjectRequest } from "@/lib/client/projects-api";
import { ValidationError } from "@/lib/domain/errors";
import type { CalendarMonth } from "@/lib/domain/calendar";
import type { Person } from "@/lib/domain/person";
import {
  PROJECT_DESCRIPTION_MAX_LENGTH,
  PROJECT_NAME_MAX_LENGTH,
  PROJECT_STATUSES,
  PROJECT_STATUS_LABELS,
  parseProjectDraft,
  projectPeopleCount,
  projectProgress,
  type Project,
  type ProjectStatus,
} from "@/lib/domain/project";
import { formatDate } from "@/lib/format";
import { ConfirmDialog } from "./ConfirmDialog";
import { ProjectCalendar } from "./ProjectCalendar";
import { ProjectRolesPanel } from "./ProjectRolesPanel";
import { ProjectTasksPanel } from "./ProjectTasksPanel";

interface ProjectDetailProps {
  project: Project;
  people: Person[];
  todayKey: string;
  initialMonth: CalendarMonth;
}

type ProjectTab = "tasks" | "roles" | "calendar";

const TABS: readonly { id: ProjectTab; label: string }[] = [
  { id: "tasks", label: "Tasks" },
  { id: "roles", label: "Roles & people" },
  { id: "calendar", label: "Calendar" },
];

export function ProjectDetail({
  project: initialProject,
  people,
  todayKey,
  initialMonth,
}: ProjectDetailProps) {
  const router = useRouter();
  const [project, setProject] = useState<Project>(initialProject);
  const [tab, setTab] = useState<ProjectTab>("tasks");

  const [editing, setEditing] = useState(false);
  const [editName, setEditName] = useState(initialProject.name);
  const [editDescription, setEditDescription] = useState(initialProject.description);
  const [editStatus, setEditStatus] = useState<ProjectStatus>(initialProject.status);
  const [editStartDate, setEditStartDate] = useState(initialProject.startDate);
  const [editDueDate, setEditDueDate] = useState(initialProject.dueDate);
  const [editErrors, setEditErrors] = useState<Record<string, string>>({});
  const [editFormError, setEditFormError] = useState<string | null>(null);
  const [savingDetails, setSavingDetails] = useState(false);
  const [detailsMessage, setDetailsMessage] = useState<string | null>(null);

  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const openTasks = project.tasks.filter((task) => task.status === "open").length;
  const doneTasks = project.tasks.length - openTasks;
  const peopleCount = projectPeopleCount(project);
  const progress = projectProgress(project);

  function startEditing() {
    setEditName(project.name);
    setEditDescription(project.description);
    setEditStatus(project.status);
    setEditStartDate(project.startDate);
    setEditDueDate(project.dueDate);
    setEditErrors({});
    setEditFormError(null);
    setDetailsMessage(null);
    setEditing(true);
  }

  async function handleEditSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (savingDetails) {
      return;
    }
    setEditFormError(null);

    let draft;
    try {
      draft = parseProjectDraft({
        name: editName,
        description: editDescription,
        status: editStatus,
        startDate: editStartDate,
        dueDate: editDueDate,
      });
    } catch (error) {
      if (error instanceof ValidationError) {
        setEditErrors(error.fields);
        return;
      }
      throw error;
    }

    setSavingDetails(true);
    try {
      const updated = await updateProjectRequest(project.id, draft);
      setProject(updated);
      setEditing(false);
      setEditErrors({});
      setDetailsMessage("Project details updated.");
    } catch (error) {
      if (error instanceof ApiError) {
        setEditErrors(error.fields);
        if (Object.keys(error.fields).length === 0) {
          setEditFormError(error.message);
        }
      } else {
        setEditFormError("Could not save the project. Try again.");
      }
    } finally {
      setSavingDetails(false);
    }
  }

  async function handleDelete() {
    if (deleting) {
      return;
    }
    setDeleting(true);
    setDeleteError(null);
    try {
      await deleteProjectRequest(project.id);
      router.push("/projects");
      router.refresh();
    } catch (error) {
      setDeleteError(
        error instanceof ApiError ? error.message : "Could not remove this project. Try again.",
      );
      setDeleting(false);
    }
  }

  function clearEditError(field: string) {
    setEditErrors((previous) => {
      if (!(field in previous)) {
        return previous;
      }
      const next = { ...previous };
      delete next[field];
      return next;
    });
  }

  return (
    <div className="page">
      <nav className="breadcrumbs" aria-label="Breadcrumb">
        <Link href="/projects" className="back-link">
          <span aria-hidden="true">←</span> Projects
        </Link>
      </nav>

      <header className="card detail-header project-header">
        <div className="detail-header__main">
          <p className="eyebrow">Project</p>
          <div className="project-header__title-row">
            <h1 className="detail-header__name">{project.name}</h1>
            <span className={`project-status project-status--${project.status}`}>
              {PROJECT_STATUS_LABELS[project.status]}
            </span>
          </div>
          <div className="detail-header__meta">
            <span className="role-chip">
              {formatDate(project.startDate)} → {formatDate(project.dueDate)}
            </span>
            <span className="detail-header__added">Created {formatDate(project.createdAt)}</span>
          </div>
          {project.description.length > 0 && (
            <p className="project-header__description">{project.description}</p>
          )}
        </div>
        <div className="detail-header__actions">
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => (editing ? setEditing(false) : startEditing())}
            aria-expanded={editing}
            aria-controls="edit-project-form"
          >
            {editing ? "Close" : "Edit project"}
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-ghost--danger"
            onClick={() => {
              setConfirmingDelete(true);
              setDeleteError(null);
            }}
          >
            Remove project
          </button>
        </div>
      </header>

      {detailsMessage && (
        <p className="form-status form-status--standalone" role="status">
          {detailsMessage}
        </p>
      )}

      {editing && (
        <form
          id="edit-project-form"
          className="card inline-edit project-edit"
          onSubmit={handleEditSubmit}
          noValidate
          aria-label="Edit project details"
        >
          <div className="field">
            <label htmlFor="edit-project-name">Name</label>
            <input
              id="edit-project-name"
              name="name"
              type="text"
              autoComplete="off"
              value={editName}
              onChange={(event) => {
                setEditName(event.target.value);
                clearEditError("name");
              }}
              maxLength={PROJECT_NAME_MAX_LENGTH}
              aria-invalid={Boolean(editErrors.name)}
              aria-describedby={editErrors.name ? "edit-project-name-error" : undefined}
            />
            {editErrors.name && (
              <p className="field-error" id="edit-project-name-error">
                {editErrors.name}
              </p>
            )}
          </div>

          <div className="field">
            <label htmlFor="edit-project-status">Status</label>
            <select
              id="edit-project-status"
              name="status"
              value={editStatus}
              onChange={(event) => {
                setEditStatus(event.target.value as ProjectStatus);
                clearEditError("status");
              }}
              aria-invalid={Boolean(editErrors.status)}
              aria-describedby={editErrors.status ? "edit-project-status-error" : undefined}
            >
              {PROJECT_STATUSES.map((entry) => (
                <option key={entry} value={entry}>
                  {PROJECT_STATUS_LABELS[entry]}
                </option>
              ))}
            </select>
            {editErrors.status && (
              <p className="field-error" id="edit-project-status-error">
                {editErrors.status}
              </p>
            )}
          </div>

          <div className="field project-edit__wide">
            <label htmlFor="edit-project-description">
              Description <span className="field__optional">optional</span>
            </label>
            <textarea
              id="edit-project-description"
              name="description"
              value={editDescription}
              onChange={(event) => {
                setEditDescription(event.target.value);
                clearEditError("description");
              }}
              maxLength={PROJECT_DESCRIPTION_MAX_LENGTH}
              aria-invalid={Boolean(editErrors.description)}
              aria-describedby={
                editErrors.description ? "edit-project-description-error" : undefined
              }
            />
            {editErrors.description && (
              <p className="field-error" id="edit-project-description-error">
                {editErrors.description}
              </p>
            )}
          </div>

          <div className="field">
            <label htmlFor="edit-project-start-date">Start date</label>
            <input
              id="edit-project-start-date"
              name="startDate"
              type="date"
              autoComplete="off"
              value={editStartDate}
              onChange={(event) => {
                setEditStartDate(event.target.value);
                clearEditError("startDate");
                clearEditError("dueDate");
              }}
              aria-invalid={Boolean(editErrors.startDate)}
              aria-describedby={
                editErrors.startDate ? "edit-project-start-date-error" : undefined
              }
            />
            {editErrors.startDate && (
              <p className="field-error" id="edit-project-start-date-error">
                {editErrors.startDate}
              </p>
            )}
          </div>

          <div className="field">
            <label htmlFor="edit-project-due-date">Due date</label>
            <input
              id="edit-project-due-date"
              name="dueDate"
              type="date"
              autoComplete="off"
              value={editDueDate}
              onChange={(event) => {
                setEditDueDate(event.target.value);
                clearEditError("dueDate");
              }}
              aria-invalid={Boolean(editErrors.dueDate)}
              aria-describedby={editErrors.dueDate ? "edit-project-due-date-error" : undefined}
            />
            {editErrors.dueDate && (
              <p className="field-error" id="edit-project-due-date-error">
                {editErrors.dueDate}
              </p>
            )}
          </div>

          <div className="inline-edit__actions">
            {editFormError && (
              <p className="form-alert" role="alert">
                {editFormError}
              </p>
            )}
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => setEditing(false)}
              disabled={savingDetails}
            >
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={savingDetails}>
              {savingDetails ? "Saving…" : "Save changes"}
            </button>
          </div>
        </form>
      )}

      {confirmingDelete && (
        <ConfirmDialog
          title={`Remove ${project.name}?`}
          description="This deletes the project with its roles, tasks, and calendar entries. People stay in your roster. It cannot be undone."
          confirmLabel={`Yes, remove ${project.name}`}
          busyLabel="Removing…"
          busy={deleting}
          error={deleteError}
          onConfirm={() => void handleDelete()}
          onCancel={() => {
            setConfirmingDelete(false);
            setDeleteError(null);
          }}
        />
      )}

      <div className="stat-strip project-stats" aria-label="Project summary">
        <div className="stat">
          <span className="stat__value">{project.roles.length}</span>
          <span className="stat__label">{project.roles.length === 1 ? "role" : "roles"}</span>
        </div>
        <div className="stat">
          <span className="stat__value">{peopleCount}</span>
          <span className="stat__label">{peopleCount === 1 ? "person" : "people"}</span>
        </div>
        <div className="stat">
          <span className="stat__value">{openTasks}</span>
          <span className="stat__label">open tasks</span>
        </div>
        <div className="stat">
          <span className="stat__value">{doneTasks}</span>
          <span className="stat__label">done tasks</span>
        </div>
        <div className="stat">
          <span className="stat__value">{progress}%</span>
          <span className="stat__label">complete</span>
        </div>
      </div>

      <div className="project-tabs" role="tablist" aria-label="Project sections">
        {TABS.map((entry) => (
          <button
            key={entry.id}
            type="button"
            role="tab"
            id={`project-tab-${entry.id}`}
            aria-selected={tab === entry.id}
            aria-controls={`project-panel-${entry.id}`}
            className={`project-tab${tab === entry.id ? " project-tab--active" : ""}`}
            onClick={() => setTab(entry.id)}
          >
            {entry.label}
          </button>
        ))}
      </div>

      <section
        id="project-panel-tasks"
        role="tabpanel"
        aria-labelledby="project-tab-tasks"
        hidden={tab !== "tasks"}
      >
        {tab === "tasks" && (
          <ProjectTasksPanel
            project={project}
            people={people}
            todayKey={todayKey}
            onProjectChange={setProject}
          />
        )}
      </section>

      <section
        id="project-panel-roles"
        role="tabpanel"
        aria-labelledby="project-tab-roles"
        hidden={tab !== "roles"}
      >
        {tab === "roles" && (
          <ProjectRolesPanel
            project={project}
            people={people}
            onProjectChange={setProject}
          />
        )}
      </section>

      <section
        id="project-panel-calendar"
        role="tabpanel"
        aria-labelledby="project-tab-calendar"
        hidden={tab !== "calendar"}
      >
        {tab === "calendar" && (
          <ProjectCalendar
            project={project}
            people={people}
            todayKey={todayKey}
            initialMonth={initialMonth}
          />
        )}
      </section>
    </div>
  );
}
