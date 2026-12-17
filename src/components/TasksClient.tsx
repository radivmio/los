"use client";

import { useMemo, useRef, useState, type FormEvent } from "react";
import { ApiError, createTaskRequest, deleteTaskRequest } from "@/lib/client/tasks-api";
import { ValidationError } from "@/lib/domain/errors";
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
} from "@/lib/domain/task";
import { formatDate, formatDuration } from "@/lib/format";

interface TasksClientProps {
  initialTasks: Task[];
}

function sortTasks(tasks: Task[]): Task[] {
  return [...tasks].sort(compareTasksByDueDate);
}

export function TasksClient({ initialTasks }: TasksClientProps) {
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
  const [removeError, setRemoveError] = useState<string | null>(null);
  const titleInputRef = useRef<HTMLInputElement>(null);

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
    if (needle.length === 0) {
      return tasks;
    }
    return tasks.filter(
      (task) =>
        task.title.toLowerCase().includes(needle) ||
        task.tags.some((tag) => tag.includes(needle)),
    );
  }, [tasks, query]);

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

  async function handleRemove(task: Task) {
    if (removingId !== null) {
      return;
    }
    setRemovingId(task.id);
    setRemoveError(null);
    setStatusMessage(null);
    try {
      await deleteTaskRequest(task.id);
      setTasks((previous) => previous.filter((entry) => entry.id !== task.id));
      setStatusMessage(`${task.title} removed from your inbox.`);
    } catch (error) {
      setRemoveError(
        error instanceof ApiError ? error.message : "Could not remove this task. Try again.",
      );
    } finally {
      setRemovingId(null);
    }
  }

  return (
    <div className="page">
      <header className="page-header">
        <div className="page-header__text">
          <p className="eyebrow">Tasks</p>
          <h1>Inbox</h1>
          <p className="page-subtitle">
            Capture tasks as they come in. Every task carries tags, time needed, energy
            needed, and a due date so you can sort the inbox later.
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
                  type="search"
                  placeholder="Search title or tag"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                />
              </div>
            )}
          </div>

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
              <p className="empty__title">No matches for “{query.trim()}”</p>
              <p className="empty__text">Try a different title or tag.</p>
              <button type="button" className="btn btn-ghost" onClick={() => setQuery("")}>
                Clear search
              </button>
            </div>
          ) : (
            <ul className="task-list" aria-label="Inbox tasks">
              {filteredTasks.map((task) => (
                <li key={task.id} className="card task-card">
                  <div className="task-card__head">
                    <h3 className="task-card__title">{task.title}</h3>
                    <button
                      type="button"
                      className="btn btn-ghost btn-ghost--danger btn-sm"
                      onClick={() => handleRemove(task)}
                      disabled={removingId === task.id}
                      aria-label={`Remove ${task.title}`}
                    >
                      {removingId === task.id ? "Removing…" : "Remove"}
                    </button>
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
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
