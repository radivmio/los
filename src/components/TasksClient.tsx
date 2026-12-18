"use client";

import { useRouter } from "next/navigation";
import { useMemo, useRef, useState, type FormEvent } from "react";
import { addProjectTaskRequest } from "@/lib/client/projects-api";
import {
  ApiError,
  createTaskRequest,
  deleteTaskRequest,
  updateTaskRequest,
} from "@/lib/client/tasks-api";
import { ValidationError } from "@/lib/domain/errors";
import type { Person } from "@/lib/domain/person";
import type { Project } from "@/lib/domain/project";
import {
  ENERGY_LABELS,
  ENERGY_LEVELS,
  TASK_TAG_MAX_LENGTH,
  TASK_TIME_MINUTES_MAX,
  TASK_TIME_MINUTES_MIN,
  TASK_TITLE_MAX_LENGTH,
  compareTasksByDueDate,
  parseTaskDraft,
  type EnergyLevel,
  type Task,
  type TaskDraft,
  type TaskStatus,
} from "@/lib/domain/task";
import { formatDate, formatDuration } from "@/lib/format";
import { ConfirmDialog } from "./ConfirmDialog";

interface TasksClientProps {
  initialTasks: Task[];
  projects?: Project[];
  people?: Person[];
}

interface TaskEditState {
  taskId: string;
  title: string;
  tags: string;
  timeMinutes: string;
  energy: EnergyLevel | "";
  dueDate: string;
  projectId: string;
  roleId: string;
  assigneeId: string;
  errors: Record<string, string>;
  formError: string | null;
}

const EDITABLE_FIELDS = new Set([
  "title",
  "tags",
  "timeMinutes",
  "energy",
  "dueDate",
  "roleId",
  "assigneeId",
]);

type StatusFilter = "all" | TaskStatus;

function sortTasks(tasks: Task[]): Task[] {
  return [...tasks].sort(compareTasksByDueDate);
}

export function TasksClient({
  initialTasks,
  projects = [],
  people = [],
}: TasksClientProps) {
  const router = useRouter();
  const [tasks, setTasks] = useState<Task[]>(() => sortTasks(initialTasks));
  const [title, setTitle] = useState("");
  const [tagsInput, setTagsInput] = useState("");
  const [timeMinutesInput, setTimeMinutesInput] = useState("");
  const [energy, setEnergy] = useState<EnergyLevel | "">("");
  const [dueDate, setDueDate] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [query, setQuery] = useState("");
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [confirmingRemove, setConfirmingRemove] = useState<Task | null>(null);
  const [confirmError, setConfirmError] = useState<string | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [removeError, setRemoveError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [editing, setEditing] = useState<TaskEditState | null>(null);
  const [savingTaskId, setSavingTaskId] = useState<string | null>(null);
  const titleInputRef = useRef<HTMLInputElement>(null);

  const openCount = tasks.filter((task) => task.status === "open").length;
  const doneCount = tasks.length - openCount;
  const totalMinutes = tasks.reduce((sum, task) => sum + task.timeMinutes, 0);
  const tagCount = useMemo(() => {
    const tags = new Set<string>();
    for (const task of tasks) {
      for (const tag of task.tags) {
        tags.add(tag);
      }
    }
    return tags.size;
  }, [tasks]);

  const filteredTasks = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return tasks.filter((task) => {
      if (statusFilter !== "all" && task.status !== statusFilter) {
        return false;
      }
      if (needle.length === 0) {
        return true;
      }
      return (
        task.title.toLowerCase().includes(needle) ||
        task.tags.some((tag) => tag.includes(needle))
      );
    });
  }, [tasks, query, statusFilter]);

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

  function startEditing(task: Task) {
    if (savingTaskId !== null) {
      return;
    }
    setStatusMessage(null);
    setRemoveError(null);
    setEditing({
      taskId: task.id,
      title: task.title,
      tags: task.tags.join(", "),
      timeMinutes: String(task.timeMinutes),
      energy: task.energy,
      dueDate: task.dueDate,
      projectId: "",
      roleId: "",
      assigneeId: "",
      errors: {},
      formError: null,
    });
  }

  function updateEditField<K extends keyof TaskEditState>(
    field: K,
    value: TaskEditState[K],
  ) {
    setEditing((current) => {
      if (!current) {
        return current;
      }
      const errors = { ...current.errors };
      delete errors[field as string];
      return { ...current, [field]: value, errors, formError: null };
    });
  }

  function handleEditProjectChange(projectId: string) {
    setEditing((current) => {
      if (!current) {
        return current;
      }
      const errors = { ...current.errors };
      delete errors.roleId;
      return { ...current, projectId, roleId: "", errors, formError: null };
    });
  }

  function handleEditRoleChange(roleId: string) {
    setEditing((current) => {
      if (!current) {
        return current;
      }
      const selectedProject =
        current.projectId === ""
          ? undefined
          : projects.find((project) => project.id === current.projectId);
      const role = selectedProject?.roles.find((entry) => entry.id === roleId);
      const errors = { ...current.errors };
      delete errors.roleId;
      return {
        ...current,
        roleId,
        assigneeId:
          current.assigneeId === "" && role?.personId ? role.personId : current.assigneeId,
        errors,
        formError: null,
      };
    });
  }

  function applyEditApiError(taskId: string, error: ApiError) {
    const fieldErrors: Record<string, string> = {};
    let otherError: string | null = null;
    for (const [field, message] of Object.entries(error.fields)) {
      if (EDITABLE_FIELDS.has(field)) {
        fieldErrors[field] = message;
      } else if (otherError === null) {
        otherError = message;
      }
    }
    setEditing((current) =>
      current && current.taskId === taskId
        ? {
            ...current,
            errors: fieldErrors,
            formError:
              Object.keys(error.fields).length === 0 ? error.message : otherError,
          }
        : current,
    );
  }

  async function handleEditSubmit(event: FormEvent<HTMLFormElement>, task: Task) {
    event.preventDefault();
    if (!editing || editing.taskId !== task.id || savingTaskId !== null) {
      return;
    }
    const current = editing;
    const trimmedTime = current.timeMinutes.trim();
    let draft: TaskDraft;
    try {
      draft = parseTaskDraft({
        title: current.title,
        tags: current.tags,
        timeMinutes: trimmedTime === "" ? undefined : Number(trimmedTime),
        energy: current.energy,
        dueDate: current.dueDate,
        status: task.status,
      });
    } catch (error) {
      if (error instanceof ValidationError) {
        setEditing({ ...current, errors: error.fields, formError: null });
        return;
      }
      throw error;
    }

    const targetProject =
      current.projectId === ""
        ? null
        : projects.find((project) => project.id === current.projectId) ?? null;
    if (current.projectId !== "" && !targetProject) {
      setEditing({
        ...current,
        errors: {},
        formError: "Choose a project from this list.",
      });
      return;
    }

    setSavingTaskId(task.id);
    setRemoveError(null);
    setStatusMessage(null);
    try {
      if (targetProject) {
        await addProjectTaskRequest(targetProject.id, {
          ...draft,
          roleId: current.roleId === "" ? null : current.roleId,
          assigneeId: current.assigneeId === "" ? null : current.assigneeId,
          fromTaskId: task.id,
        });
        setTasks((previous) => previous.filter((entry) => entry.id !== task.id));
        setEditing(null);
        setStatusMessage(`${draft.title} moved to ${targetProject.name}.`);
        router.refresh();
      } else {
        const updated = await updateTaskRequest(task.id, draft);
        setTasks((previous) =>
          sortTasks(previous.map((entry) => (entry.id === task.id ? updated : entry))),
        );
        setEditing(null);
        setStatusMessage(`${updated.title} updated.`);
      }
    } catch (error) {
      if (error instanceof ApiError) {
        applyEditApiError(task.id, error);
      } else {
        setEditing((currentEdit) =>
          currentEdit && currentEdit.taskId === task.id
            ? {
                ...currentEdit,
                errors: {},
                formError: "Could not save this task. Try again.",
              }
            : currentEdit,
        );
      }
    } finally {
      setSavingTaskId(null);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) {
      return;
    }
    setFormError(null);
    setStatusMessage(null);
    setRemoveError(null);

    const trimmedTime = timeMinutesInput.trim();
    let draft;
    try {
      draft = parseTaskDraft({
        title,
        tags: tagsInput,
        timeMinutes: trimmedTime === "" ? undefined : Number(trimmedTime),
        energy,
        dueDate,
      });
    } catch (error) {
      if (error instanceof ValidationError) {
        setFieldErrors(error.fields);
        return;
      }
      throw error;
    }

    setSubmitting(true);
    try {
      const task = await createTaskRequest(draft);
      setTasks((previous) => sortTasks([...previous, task]));
      setTitle("");
      setTagsInput("");
      setTimeMinutesInput("");
      setEnergy("");
      setDueDate("");
      setFieldErrors({});
      setStatusMessage(`${task.title} added to your inbox.`);
      titleInputRef.current?.focus();
    } catch (error) {
      if (error instanceof ApiError) {
        setFieldErrors(error.fields);
        if (Object.keys(error.fields).length === 0) {
          setFormError(error.message);
        }
      } else {
        setFormError("Could not add this task. Try again.");
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function handleToggleStatus(task: Task) {
    if (togglingId !== null) {
      return;
    }
    const nextStatus: TaskStatus = task.status === "done" ? "open" : "done";
    setTogglingId(task.id);
    setRemoveError(null);
    setStatusMessage(null);
    try {
      const updated = await updateTaskRequest(task.id, {
        title: task.title,
        tags: task.tags,
        timeMinutes: task.timeMinutes,
        energy: task.energy,
        dueDate: task.dueDate,
        status: nextStatus,
      });
      setTasks((previous) =>
        sortTasks(previous.map((entry) => (entry.id === task.id ? updated : entry))),
      );
      setStatusMessage(
        nextStatus === "done"
          ? `${task.title} marked done.`
          : `${task.title} marked open.`,
      );
    } catch (error) {
      setRemoveError(
        error instanceof ApiError
          ? error.message
          : "Could not update this task. Try again.",
      );
    } finally {
      setTogglingId(null);
    }
  }

  async function handleRemove(task: Task): Promise<boolean> {
    if (removingId !== null) {
      return false;
    }
    setRemovingId(task.id);
    setConfirmError(null);
    setStatusMessage(null);
    try {
      await deleteTaskRequest(task.id);
      setTasks((previous) => previous.filter((entry) => entry.id !== task.id));
      setStatusMessage(`${task.title} removed from your inbox.`);
      return true;
    } catch (error) {
      setConfirmError(
        error instanceof ApiError ? error.message : "Could not remove this task. Try again.",
      );
      return false;
    } finally {
      setRemovingId(null);
    }
  }

  async function confirmRemove() {
    if (!confirmingRemove) {
      return;
    }
    const removed = await handleRemove(confirmingRemove);
    if (removed) {
      setConfirmingRemove(null);
    }
  }

  return (
    <div className="page">
      <header className="page-header">
        <div className="page-header__text">
          <p className="eyebrow">Tasks</p>
          <h1>Inbox</h1>
          <p className="page-subtitle">
            Capture tasks as they come in, then mark them done as you finish them. Every
            task carries tags, time needed, energy needed, and a due date.
          </p>
        </div>
        <div className="stat-strip" aria-label="Inbox summary">
          <div className="stat">
            <span className="stat__value">{tasks.length}</span>
            <span className="stat__label">{tasks.length === 1 ? "task" : "tasks"}</span>
          </div>
          <div className="stat">
            <span className="stat__value">{formatDuration(totalMinutes)}</span>
            <span className="stat__label">total time</span>
          </div>
          <div className="stat">
            <span className="stat__value">{tagCount}</span>
            <span className="stat__label">{tagCount === 1 ? "tag" : "tags"}</span>
          </div>
        </div>
      </header>

      <div className="tasks-layout">
        <section className="card add-card" aria-labelledby="add-task-heading">
          <p className="eyebrow">New task</p>
          <h2 id="add-task-heading">Add a task</h2>
          <p className="card-subtitle">
            Drop it in the inbox now. You can sort by tags, time, energy, and due date
            later.
          </p>

          <form onSubmit={handleSubmit} noValidate className="form-stack">
            <div className="field">
              <label htmlFor="task-title">Title</label>
              <input
                id="task-title"
                ref={titleInputRef}
                name="title"
                type="text"
                value={title}
                onChange={(event) => {
                  setTitle(event.target.value);
                  clearFieldError("title");
                  setStatusMessage(null);
                }}
                placeholder="e.g. Call the bank about the transfer"
                autoComplete="off"
                maxLength={TASK_TITLE_MAX_LENGTH}
                aria-invalid={Boolean(fieldErrors.title)}
                aria-describedby={fieldErrors.title ? "task-title-error" : undefined}
              />
              {fieldErrors.title && (
                <p className="field-error" id="task-title-error">
                  {fieldErrors.title}
                </p>
              )}
            </div>

            <div className="field">
              <label htmlFor="task-tags">Tags</label>
              <input
                id="task-tags"
                name="tags"
                type="text"
                spellCheck={false}
                value={tagsInput}
                onChange={(event) => {
                  setTagsInput(event.target.value);
                  clearFieldError("tags");
                  setStatusMessage(null);
                }}
                placeholder="e.g. admin, phone, money"
                autoComplete="off"
                maxLength={TASK_TAG_MAX_LENGTH * 8}
                aria-invalid={Boolean(fieldErrors.tags)}
                aria-describedby={
                  fieldErrors.tags ? "task-tags-error" : "task-tags-hint"
                }
              />
              <p className="field__hint" id="task-tags-hint">
                Comma-separated, lowercase, up to 8 tags.
              </p>
              {fieldErrors.tags && (
                <p className="field-error" id="task-tags-error">
                  {fieldErrors.tags}
                </p>
              )}
            </div>

            <div className="form-row">
              <div className="field">
                <label htmlFor="task-time">Time needed (min)</label>
                <input
                  id="task-time"
                  name="timeMinutes"
                  type="number"
                  inputMode="numeric"
                  min={TASK_TIME_MINUTES_MIN}
                  max={TASK_TIME_MINUTES_MAX}
                  step={1}
                  autoComplete="off"
                  value={timeMinutesInput}
                  onChange={(event) => {
                    setTimeMinutesInput(event.target.value);
                    clearFieldError("timeMinutes");
                    setStatusMessage(null);
                  }}
                  placeholder="30"
                  aria-invalid={Boolean(fieldErrors.timeMinutes)}
                  aria-describedby={
                    fieldErrors.timeMinutes ? "task-time-error" : undefined
                  }
                />
                {fieldErrors.timeMinutes && (
                  <p className="field-error" id="task-time-error">
                    {fieldErrors.timeMinutes}
                  </p>
                )}
              </div>

              <div className="field">
                <label htmlFor="task-energy">Energy needed</label>
                <select
                  id="task-energy"
                  name="energy"
                  value={energy}
                  onChange={(event) => {
                    setEnergy(event.target.value as EnergyLevel | "");
                    clearFieldError("energy");
                    setStatusMessage(null);
                  }}
                  aria-invalid={Boolean(fieldErrors.energy)}
                  aria-describedby={fieldErrors.energy ? "task-energy-error" : undefined}
                >
                  <option value="" disabled>
                    Choose…
                  </option>
                  {ENERGY_LEVELS.map((level) => (
                    <option key={level} value={level}>
                      {ENERGY_LABELS[level]}
                    </option>
                  ))}
                </select>
                {fieldErrors.energy && (
                  <p className="field-error" id="task-energy-error">
                    {fieldErrors.energy}
                  </p>
                )}
              </div>
            </div>

            <div className="field">
              <label htmlFor="task-due-date">Due date</label>
              <input
                id="task-due-date"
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
                aria-describedby={fieldErrors.dueDate ? "task-due-date-error" : undefined}
              />
              {fieldErrors.dueDate && (
                <p className="field-error" id="task-due-date-error">
                  {fieldErrors.dueDate}
                </p>
              )}
            </div>

            {formError && (
              <p className="form-alert" role="alert">
                {formError}
              </p>
            )}

            <button type="submit" className="btn btn-primary btn-block" disabled={submitting}>
              {submitting ? "Adding…" : "Add task"}
            </button>
            <p className="form-status" role="status" aria-live="polite">
              {statusMessage}
            </p>
          </form>
        </section>

        <section className="roster" aria-labelledby="inbox-heading">
          <div className="roster__head">
            <h2 id="inbox-heading">Inbox</h2>
            {tasks.length > 0 && (
              <div className="search">
                <label htmlFor="tasks-search" className="sr-only">
                  Search tasks
                </label>
                <input
                  id="tasks-search"
                  name="task-search"
                  type="search"
                  autoComplete="off"
                  placeholder="Search title or tag"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                />
              </div>
            )}
          </div>

          {tasks.length > 0 && (
            <div className="task-filters" role="group" aria-label="Filter tasks by status">
              {(
                [
                  ["all", "All", tasks.length],
                  ["open", "Open", openCount],
                  ["done", "Done", doneCount],
                ] as const
              ).map(([value, label, count]) => (
                <button
                  key={value}
                  type="button"
                  className={`filter-tab${statusFilter === value ? " filter-tab--active" : ""}`}
                  aria-pressed={statusFilter === value}
                  onClick={() => setStatusFilter(value)}
                >
                  {label} <span className="filter-tab__count">{count}</span>
                </button>
              ))}
            </div>
          )}

          {removeError && (
            <p className="form-alert inbox-alert" role="alert">
              {removeError}
            </p>
          )}

          {tasks.length === 0 ? (
            <div className="card empty">
              <p className="empty__title">No tasks yet</p>
              <p className="empty__text">
                Capture your first task with a title, tags, time needed, energy needed, and
                a due date.
              </p>
            </div>
          ) : filteredTasks.length === 0 ? (
            <div className="card empty">
              <p className="empty__title">
                {query.trim().length > 0
                  ? `No matches for “${query.trim()}”`
                  : statusFilter === "done"
                    ? "No done tasks yet"
                    : "No open tasks"}
              </p>
              <p className="empty__text">
                {query.trim().length > 0
                  ? "Try a different title, tag, or status filter."
                  : statusFilter === "done"
                    ? "Mark a task done and it will show up here."
                    : "Every task is done. Add a new one or restore a task."}
              </p>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => {
                  setQuery("");
                  setStatusFilter("all");
                }}
              >
                {query.trim().length > 0 ? "Clear search" : "Show all tasks"}
              </button>
            </div>
          ) : (
            <ul className="task-list" aria-label="Inbox tasks">
              {filteredTasks.map((task) => {
                const done = task.status === "done";
                const isEditing = editing?.taskId === task.id;
                const editingProject =
                  isEditing && editing && editing.projectId !== ""
                    ? projects.find((project) => project.id === editing.projectId) ?? null
                    : null;
                const busySaving = savingTaskId === task.id;
                return (
                <li
                  key={task.id}
                  className={`card task-card${done ? " task-card--done" : ""}${
                    isEditing ? " task-card--editing" : ""
                  }`}
                >
                  {isEditing && editing ? (
                    <form
                      className="task-edit"
                      aria-label={`Edit ${task.title}`}
                      onSubmit={(event) => void handleEditSubmit(event, task)}
                      noValidate
                    >
                      <div className="task-edit__grid">
                        <div className="field task-edit__wide">
                          <label htmlFor={`edit-task-title-${task.id}`}>Title</label>
                          <input
                            id={`edit-task-title-${task.id}`}
                            name="title"
                            type="text"
                            value={editing.title}
                            onChange={(event) => updateEditField("title", event.target.value)}
                            autoComplete="off"
                            maxLength={TASK_TITLE_MAX_LENGTH}
                            disabled={busySaving}
                            aria-invalid={Boolean(editing.errors.title)}
                          />
                          {editing.errors.title && (
                            <p className="field-error">{editing.errors.title}</p>
                          )}
                        </div>

                        <div className="field task-edit__wide">
                          <label htmlFor={`edit-task-tags-${task.id}`}>Tags</label>
                          <input
                            id={`edit-task-tags-${task.id}`}
                            name="tags"
                            type="text"
                            spellCheck={false}
                            value={editing.tags}
                            onChange={(event) => updateEditField("tags", event.target.value)}
                            autoComplete="off"
                            maxLength={TASK_TAG_MAX_LENGTH * 8}
                            disabled={busySaving}
                            aria-invalid={Boolean(editing.errors.tags)}
                          />
                          <p className="field__hint">Comma-separated, lowercase, up to 8 tags.</p>
                          {editing.errors.tags && (
                            <p className="field-error">{editing.errors.tags}</p>
                          )}
                        </div>

                        <div className="field">
                          <label htmlFor={`edit-task-time-${task.id}`}>
                            Time needed (min)
                          </label>
                          <input
                            id={`edit-task-time-${task.id}`}
                            name="timeMinutes"
                            type="number"
                            inputMode="numeric"
                            min={TASK_TIME_MINUTES_MIN}
                            max={TASK_TIME_MINUTES_MAX}
                            step={1}
                            autoComplete="off"
                            value={editing.timeMinutes}
                            onChange={(event) =>
                              updateEditField("timeMinutes", event.target.value)
                            }
                            disabled={busySaving}
                            aria-invalid={Boolean(editing.errors.timeMinutes)}
                          />
                          {editing.errors.timeMinutes && (
                            <p className="field-error">{editing.errors.timeMinutes}</p>
                          )}
                        </div>

                        <div className="field">
                          <label htmlFor={`edit-task-energy-${task.id}`}>Energy needed</label>
                          <select
                            id={`edit-task-energy-${task.id}`}
                            name="energy"
                            value={editing.energy}
                            onChange={(event) =>
                              updateEditField("energy", event.target.value as EnergyLevel | "")
                            }
                            disabled={busySaving}
                            aria-invalid={Boolean(editing.errors.energy)}
                          >
                            <option value="" disabled>
                              Choose…
                            </option>
                            {ENERGY_LEVELS.map((level) => (
                              <option key={level} value={level}>
                                {ENERGY_LABELS[level]}
                              </option>
                            ))}
                          </select>
                          {editing.errors.energy && (
                            <p className="field-error">{editing.errors.energy}</p>
                          )}
                        </div>

                        <div className="field">
                          <label htmlFor={`edit-task-due-${task.id}`}>Due date</label>
                          <input
                            id={`edit-task-due-${task.id}`}
                            name="dueDate"
                            type="date"
                            autoComplete="off"
                            value={editing.dueDate}
                            onChange={(event) => updateEditField("dueDate", event.target.value)}
                            disabled={busySaving}
                            aria-invalid={Boolean(editing.errors.dueDate)}
                          />
                          {editing.errors.dueDate && (
                            <p className="field-error">{editing.errors.dueDate}</p>
                          )}
                        </div>

                        <div className="field">
                          <label htmlFor={`edit-task-project-${task.id}`}>Project</label>
                          <select
                            id={`edit-task-project-${task.id}`}
                            name="projectId"
                            value={editing.projectId}
                            onChange={(event) => handleEditProjectChange(event.target.value)}
                            disabled={busySaving || projects.length === 0}
                          >
                            <option value="">Keep in inbox</option>
                            {projects.map((project) => (
                              <option key={project.id} value={project.id}>
                                {project.name}
                              </option>
                            ))}
                          </select>
                        </div>

                        {editingProject && (
                          <>
                            <div className="field">
                              <label htmlFor={`edit-task-role-${task.id}`}>Role</label>
                              <select
                                id={`edit-task-role-${task.id}`}
                                name="roleId"
                                value={editing.roleId}
                                onChange={(event) => handleEditRoleChange(event.target.value)}
                                disabled={busySaving || editingProject.roles.length === 0}
                                aria-invalid={Boolean(editing.errors.roleId)}
                              >
                                <option value="">No role</option>
                                {editingProject.roles.map((role) => (
                                  <option key={role.id} value={role.id}>
                                    {role.title}
                                  </option>
                                ))}
                              </select>
                              {editing.errors.roleId && (
                                <p className="field-error">{editing.errors.roleId}</p>
                              )}
                            </div>

                            <div className="field">
                              <label htmlFor={`edit-task-assignee-${task.id}`}>
                                Assigned to
                              </label>
                              <select
                                id={`edit-task-assignee-${task.id}`}
                                name="assigneeId"
                                value={editing.assigneeId}
                                onChange={(event) =>
                                  updateEditField("assigneeId", event.target.value)
                                }
                                disabled={busySaving || people.length === 0}
                                aria-invalid={Boolean(editing.errors.assigneeId)}
                              >
                                <option value="">Unassigned</option>
                                {people.map((person) => (
                                  <option key={person.id} value={person.id}>
                                    {person.name}
                                  </option>
                                ))}
                              </select>
                              {editing.errors.assigneeId && (
                                <p className="field-error">{editing.errors.assigneeId}</p>
                              )}
                            </div>
                          </>
                        )}
                      </div>

                      {projects.length === 0 && (
                        <p className="field__hint">
                          Create a project first to move this task out of Inbox.
                        </p>
                      )}

                      {editingProject && (
                        <p className="task-edit__project-note">
                          Saving moves this task out of Inbox and onto {editingProject.name}.
                        </p>
                      )}

                      {editing.formError && (
                        <p className="form-alert" role="alert">
                          {editing.formError}
                        </p>
                      )}

                      <div className="task-edit__actions">
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => setEditing(null)}
                          disabled={busySaving}
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          className="btn btn-primary btn-sm"
                          disabled={busySaving}
                        >
                          {busySaving ? "Saving…" : "Save task"}
                        </button>
                      </div>
                    </form>
                  ) : (
                    <>
                      <div className="task-card__head">
                        <div className="task-card__title-row">
                          <button
                            type="button"
                            className="task-check"
                            onClick={() => handleToggleStatus(task)}
                            disabled={togglingId !== null || editing !== null}
                            aria-pressed={done}
                            aria-label={
                              done
                                ? `Mark ${task.title} as open`
                                : `Mark ${task.title} as done`
                            }
                          >
                            <span className="task-check__box" aria-hidden="true">
                              {done ? "✓" : ""}
                            </span>
                          </button>
                          <h3 className="task-card__title">{task.title}</h3>
                          {done && (
                            <span className="status-chip status-chip--archived">Done</span>
                          )}
                        </div>
                        <div className="task-card__actions">
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            onClick={() => startEditing(task)}
                            disabled={savingTaskId !== null || removingId !== null}
                            aria-label={`Edit ${task.title}`}
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            className="btn btn-ghost btn-ghost--danger btn-sm"
                            onClick={() => {
                              setConfirmError(null);
                              setStatusMessage(null);
                              setConfirmingRemove(task);
                            }}
                            disabled={removingId === task.id || editing !== null}
                            aria-label={`Remove ${task.title}`}
                          >
                            {removingId === task.id ? "Removing…" : "Remove"}
                          </button>
                        </div>
                      </div>

                      <div className="tag-list" aria-label={`Tags for ${task.title}`}>
                        {task.tags.map((tag) => (
                          <span key={tag} className="tag-chip">
                            #{tag}
                          </span>
                        ))}
                      </div>

                      <dl className="task-meta">
                        <div className="task-meta__item">
                          <dt>Due</dt>
                          <dd>{formatDate(task.dueDate)}</dd>
                        </div>
                        <div className="task-meta__item">
                          <dt>Time</dt>
                          <dd>{formatDuration(task.timeMinutes)}</dd>
                        </div>
                        <div className="task-meta__item">
                          <dt>Energy</dt>
                          <dd>
                            <span className={`energy-badge energy-badge--${task.energy}`}>
                              {ENERGY_LABELS[task.energy]}
                            </span>
                          </dd>
                        </div>
                      </dl>
                    </>
                  )}
                </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>

      {confirmingRemove && (
        <ConfirmDialog
          title={`Remove ${confirmingRemove.title}?`}
          description="This removes the task from your inbox. It cannot be undone."
          confirmLabel={`Yes, remove ${confirmingRemove.title}`}
          busyLabel="Removing…"
          busy={removingId === confirmingRemove.id}
          error={confirmError}
          onConfirm={() => void confirmRemove()}
          onCancel={() => {
            setConfirmingRemove(null);
            setConfirmError(null);
          }}
        />
      )}
    </div>
  );
}
