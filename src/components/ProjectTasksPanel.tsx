"use client";

import { useMemo, useRef, useState, type FormEvent } from "react";
import {
  ApiError,
  addProjectTaskRequest,
  removeProjectTaskRequest,
  updateProjectTaskRequest,
} from "@/lib/client/projects-api";
import { ValidationError } from "@/lib/domain/errors";
import type { Person } from "@/lib/domain/person";
import {
  PROJECT_TASK_MAX_TAGS,
  PROJECT_TASK_TAG_MAX_LENGTH,
  PROJECT_TASK_TIME_MINUTES_MAX,
  PROJECT_TASK_TIME_MINUTES_MIN,
  PROJECT_TASK_TITLE_MAX_LENGTH,
  parseProjectTaskDraft,
  projectRolePersonIds,
  projectTaskAssignments,
  type Project,
  type ProjectTask,
  type ProjectTaskAssignment,
  type ProjectTaskDraft,
} from "@/lib/domain/project";
import {
  ENERGY_LABELS,
  ENERGY_LEVELS,
  type EnergyLevel,
  type TaskStatus,
} from "@/lib/domain/task";
import { formatDate, formatDuration } from "@/lib/format";
import { Avatar } from "./Avatar";
import { ConfirmDialog } from "./ConfirmDialog";

interface ProjectTasksPanelProps {
  project: Project;
  people: Person[];
  todayKey: string;
  onProjectChange: (project: Project) => void;
}

type StatusFilter = "all" | TaskStatus;

function draftFromTask(task: ProjectTask, overrides: Partial<ProjectTaskDraft> = {}): ProjectTaskDraft {
  const [primary, ...extras] = projectTaskAssignments(task);
  return {
    title: task.title,
    tags: [...task.tags],
    timeMinutes: task.timeMinutes,
    energy: task.energy,
    dueDate: task.dueDate,
    status: task.status,
    roleId: primary?.roleId ?? null,
    assigneeId: primary?.personId ?? null,
    ...(extras.length > 0 ? { extraAssignments: extras } : {}),
    ...overrides,
  };
}

function draftFromAssignments(
  task: ProjectTask,
  assignments: ProjectTaskAssignment[],
): ProjectTaskDraft {
  const seenPeople = new Set<string>();
  const normalized = assignments.filter((entry) => {
    if (entry.personId === null && entry.roleId === null) {
      return false;
    }
    if (entry.personId !== null) {
      if (seenPeople.has(entry.personId)) {
        return false;
      }
      seenPeople.add(entry.personId);
    }
    return true;
  });
  const [primary, ...extras] = normalized;
  return {
    title: task.title,
    tags: [...task.tags],
    timeMinutes: task.timeMinutes,
    energy: task.energy,
    dueDate: task.dueDate,
    status: task.status,
    roleId: primary?.roleId ?? null,
    assigneeId: primary?.personId ?? null,
    extraAssignments: extras,
  };
}

export function ProjectTasksPanel({
  project,
  people,
  todayKey,
  onProjectChange,
}: ProjectTasksPanelProps) {
  const [title, setTitle] = useState("");
  const [tagsInput, setTagsInput] = useState("");
  const [timeMinutesInput, setTimeMinutesInput] = useState("");
  const [energy, setEnergy] = useState<EnergyLevel | "">("");
  const [dueDate, setDueDate] = useState(todayKey);
  const [roleId, setRoleId] = useState("");
  const [assigneeId, setAssigneeId] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [busyTaskId, setBusyTaskId] = useState<string | null>(null);
  const [listError, setListError] = useState<string | null>(null);
  const [confirmingRemove, setConfirmingRemove] = useState<ProjectTask | null>(null);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [confirmError, setConfirmError] = useState<string | null>(null);
  const titleInputRef = useRef<HTMLInputElement>(null);

  const personById = useMemo(
    () => new Map(people.map((person) => [person.id, person])),
    [people],
  );
  const roleById = useMemo(
    () => new Map(project.roles.map((role) => [role.id, role])),
    [project.roles],
  );

  const sortedTasks = useMemo(
    () =>
      [...project.tasks].sort((a, b) => {
        const due = a.dueDate.localeCompare(b.dueDate);
        if (due !== 0) {
          return due;
        }
        return a.title.localeCompare(b.title, undefined, { sensitivity: "base" });
      }),
    [project.tasks],
  );
  const openCount = project.tasks.filter((task) => task.status === "open").length;
  const doneCount = project.tasks.length - openCount;
  const visibleTasks = sortedTasks.filter(
    (task) => statusFilter === "all" || task.status === statusFilter,
  );
  const totalMinutes = project.tasks.reduce((sum, task) => sum + task.timeMinutes, 0);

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
    setListError(null);

    const trimmedTime = timeMinutesInput.trim();
    let draft: ProjectTaskDraft;
    try {
      draft = parseProjectTaskDraft({
        title,
        tags: tagsInput,
        timeMinutes: trimmedTime === "" ? undefined : Number(trimmedTime),
        energy,
        dueDate,
        roleId: roleId === "" ? null : roleId,
        assigneeId: assigneeId === "" ? null : assigneeId,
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
      const updated = await addProjectTaskRequest(project.id, draft);
      onProjectChange(updated);
      setTitle("");
      setTagsInput("");
      setTimeMinutesInput("");
      setEnergy("");
      setDueDate(todayKey);
      setRoleId("");
      setAssigneeId("");
      setFieldErrors({});
      setStatusMessage(`${draft.title} added to this project.`);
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

  async function persistDraft(
    task: ProjectTask,
    draft: ProjectTaskDraft,
    message: string | null,
  ): Promise<boolean> {
    if (busyTaskId !== null) {
      return false;
    }
    setBusyTaskId(task.id);
    setListError(null);
    setStatusMessage(null);
    try {
      const updated = await updateProjectTaskRequest(project.id, task.id, draft);
      onProjectChange(updated);
      if (message) {
        setStatusMessage(message);
      }
      return true;
    } catch (error) {
      setListError(
        error instanceof ApiError
          ? error.message
          : "Could not update this task. Try again.",
      );
      return false;
    } finally {
      setBusyTaskId(null);
    }
  }

  async function persistTask(
    task: ProjectTask,
    overrides: Partial<ProjectTaskDraft>,
    message: string | null,
  ): Promise<boolean> {
    return persistDraft(task, draftFromTask(task, overrides), message);
  }

  async function persistAssignments(
    task: ProjectTask,
    assignments: ProjectTaskAssignment[],
    message: string,
  ): Promise<boolean> {
    return persistDraft(task, draftFromAssignments(task, assignments), message);
  }

  async function handleRemove(task: ProjectTask) {
    if (removingId !== null) {
      return;
    }
    setRemovingId(task.id);
    setConfirmError(null);
    setStatusMessage(null);
    try {
      const updated = await removeProjectTaskRequest(project.id, task.id);
      onProjectChange(updated);
      setStatusMessage(`${task.title} removed from this project.`);
      setConfirmingRemove(null);
    } catch (error) {
      setConfirmError(
        error instanceof ApiError ? error.message : "Could not remove this task. Try again.",
      );
    } finally {
      setRemovingId(null);
    }
  }

  return (
    <div className="project-tasks">
      <section className="card project-add-panel" aria-labelledby="project-add-task-heading">
        <p className="eyebrow">New project task</p>
        <h2 id="project-add-task-heading">Add a task</h2>
        <p className="card-subtitle">
          Every task lands on this project&apos;s calendar and can be tied to a role and
          a person.
        </p>

        <form onSubmit={handleSubmit} noValidate className="form-stack">
          <div className="field">
            <label htmlFor="project-task-title">Title</label>
            <input
              id="project-task-title"
              ref={titleInputRef}
              name="title"
              type="text"
              value={title}
              onChange={(event) => {
                setTitle(event.target.value);
                clearFieldError("title");
                setStatusMessage(null);
              }}
              placeholder="e.g. Draft the launch plan"
              autoComplete="off"
              maxLength={PROJECT_TASK_TITLE_MAX_LENGTH}
              aria-invalid={Boolean(fieldErrors.title)}
              aria-describedby={fieldErrors.title ? "project-task-title-error" : undefined}
            />
            {fieldErrors.title && (
              <p className="field-error" id="project-task-title-error">
                {fieldErrors.title}
              </p>
            )}
          </div>

          <div className="form-row">
            <div className="field">
              <label htmlFor="project-task-tags">Tags</label>
              <input
                id="project-task-tags"
                name="tags"
                type="text"
                spellCheck={false}
                value={tagsInput}
                onChange={(event) => {
                  setTagsInput(event.target.value);
                  clearFieldError("tags");
                  setStatusMessage(null);
                }}
                placeholder="e.g. content, launch"
                autoComplete="off"
                maxLength={PROJECT_TASK_TAG_MAX_LENGTH * PROJECT_TASK_MAX_TAGS * 2}
                aria-invalid={Boolean(fieldErrors.tags)}
                aria-describedby={
                  fieldErrors.tags ? "project-task-tags-error" : "project-task-tags-hint"
                }
              />
              <p className="field__hint" id="project-task-tags-hint">
                Comma-separated, lowercase, up to 8 tags.
              </p>
              {fieldErrors.tags && (
                <p className="field-error" id="project-task-tags-error">
                  {fieldErrors.tags}
                </p>
              )}
            </div>

            <div className="field">
              <label htmlFor="project-task-due-date">Due date</label>
              <input
                id="project-task-due-date"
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
                aria-describedby={
                  fieldErrors.dueDate ? "project-task-due-date-error" : undefined
                }
              />
              {fieldErrors.dueDate && (
                <p className="field-error" id="project-task-due-date-error">
                  {fieldErrors.dueDate}
                </p>
              )}
            </div>
          </div>

          <div className="form-row">
            <div className="field">
              <label htmlFor="project-task-time">Time needed (min)</label>
              <input
                id="project-task-time"
                name="timeMinutes"
                type="number"
                inputMode="numeric"
                min={PROJECT_TASK_TIME_MINUTES_MIN}
                max={PROJECT_TASK_TIME_MINUTES_MAX}
                step={1}
                autoComplete="off"
                value={timeMinutesInput}
                onChange={(event) => {
                  setTimeMinutesInput(event.target.value);
                  clearFieldError("timeMinutes");
                  setStatusMessage(null);
                }}
                placeholder="45"
                aria-invalid={Boolean(fieldErrors.timeMinutes)}
                aria-describedby={
                  fieldErrors.timeMinutes ? "project-task-time-error" : undefined
                }
              />
              {fieldErrors.timeMinutes && (
                <p className="field-error" id="project-task-time-error">
                  {fieldErrors.timeMinutes}
                </p>
              )}
            </div>

            <div className="field">
              <label htmlFor="project-task-energy">Energy needed</label>
              <select
                id="project-task-energy"
                name="energy"
                value={energy}
                onChange={(event) => {
                  setEnergy(event.target.value as EnergyLevel | "");
                  clearFieldError("energy");
                  setStatusMessage(null);
                }}
                aria-invalid={Boolean(fieldErrors.energy)}
                aria-describedby={
                  fieldErrors.energy ? "project-task-energy-error" : undefined
                }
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
                <p className="field-error" id="project-task-energy-error">
                  {fieldErrors.energy}
                </p>
              )}
            </div>
          </div>

          <div className="form-row">
            <div className="field">
              <label htmlFor="project-task-role">Role</label>
              <select
                id="project-task-role"
                name="roleId"
                value={roleId}
                onChange={(event) => {
                  const nextRoleId = event.target.value;
                  setRoleId(nextRoleId);
                  clearFieldError("roleId");
                  setStatusMessage(null);
                  const role = project.roles.find((entry) => entry.id === nextRoleId);
                  const firstPersonId = role ? projectRolePersonIds(role)[0] : undefined;
                  if (firstPersonId && assigneeId === "") {
                    setAssigneeId(firstPersonId);
                  }
                }}
                aria-invalid={Boolean(fieldErrors.roleId)}
                aria-describedby={fieldErrors.roleId ? "project-task-role-error" : undefined}
              >
                <option value="">No role</option>
                {project.roles.map((role) => (
                  <option key={role.id} value={role.id}>
                    {role.title}
                  </option>
                ))}
              </select>
              {fieldErrors.roleId && (
                <p className="field-error" id="project-task-role-error">
                  {fieldErrors.roleId}
                </p>
              )}
            </div>

            <div className="field">
              <label htmlFor="project-task-assignee">Assigned to</label>
              <select
                id="project-task-assignee"
                name="assigneeId"
                value={assigneeId}
                onChange={(event) => {
                  setAssigneeId(event.target.value);
                  clearFieldError("assigneeId");
                  setStatusMessage(null);
                }}
                aria-invalid={Boolean(fieldErrors.assigneeId)}
                aria-describedby={
                  fieldErrors.assigneeId ? "project-task-assignee-error" : undefined
                }
              >
                <option value="">Unassigned</option>
                {people.map((person) => (
                  <option key={person.id} value={person.id}>
                    {person.name}
                  </option>
                ))}
              </select>
              {fieldErrors.assigneeId && (
                <p className="field-error" id="project-task-assignee-error">
                  {fieldErrors.assigneeId}
                </p>
              )}
            </div>
          </div>

          {people.length === 0 && (
            <p className="field__hint">
              Add people in People first to assign project tasks and roles.
            </p>
          )}

          {formError && (
            <p className="form-alert" role="alert">
              {formError}
            </p>
          )}

          <button type="submit" className="btn btn-primary" disabled={submitting}>
            {submitting ? "Adding…" : "Add task"}
          </button>
          <p className="form-status" role="status" aria-live="polite">
            {statusMessage}
          </p>
        </form>
      </section>

      <section className="project-task-list-panel" aria-labelledby="project-task-list-heading">
        <div className="project-panel-head">
          <div>
            <p className="eyebrow">Project tasks</p>
            <h2 id="project-task-list-heading">Tasks</h2>
          </div>
          <p className="project-panel-head__meta">
            {project.tasks.length} {project.tasks.length === 1 ? "task" : "tasks"} ·{" "}
            {formatDuration(totalMinutes)} total
          </p>
        </div>

        {project.tasks.length > 0 && (
          <div className="task-filters" role="group" aria-label="Filter project tasks">
            {(
              [
                ["all", "All", project.tasks.length],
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

        {listError && (
          <p className="form-alert inbox-alert" role="alert">
            {listError}
          </p>
        )}

        {project.tasks.length === 0 ? (
          <div className="card empty">
            <p className="empty__title">No tasks on this project yet</p>
            <p className="empty__text">
              Add the first task above with a due date, then it appears on the project
              calendar.
            </p>
          </div>
        ) : visibleTasks.length === 0 ? (
          <div className="card empty">
            <p className="empty__title">
              {statusFilter === "done" ? "No done tasks yet" : "No open tasks"}
            </p>
            <p className="empty__text">
              {statusFilter === "done"
                ? "Mark a task done and it will show up here."
                : "Every task on this project is done."}
            </p>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => setStatusFilter("all")}
            >
              Show all tasks
            </button>
          </div>
        ) : (
          <ul className="task-list" aria-label="Project tasks">
            {visibleTasks.map((task) => {
              const done = task.status === "done";
              const taskAssignments = projectTaskAssignments(task);
              const assignedPersonIds = new Set(
                taskAssignments
                  .map((entry) => entry.personId)
                  .filter((personId): personId is string => personId !== null),
              );
              const assignments = taskAssignments.map((entry) => ({
                roleId: entry.roleId,
                personId: entry.personId,
                person: entry.personId ? personById.get(entry.personId) : undefined,
                role: entry.roleId ? roleById.get(entry.roleId) : undefined,
              }));
              const countUnit = assignments.every((entry) => entry.personId !== null)
                ? assignments.length === 1
                  ? "person"
                  : "people"
                : assignments.length === 1
                  ? "assignment"
                  : "assignments";
              const availablePeople = people.filter(
                (person) => !assignedPersonIds.has(person.id),
              );
              return (
                <li key={task.id} className={`card task-card${done ? " task-card--done" : ""}`}>
                  <div className="task-card__head">
                    <div className="task-card__title-row">
                      <button
                        type="button"
                        className="task-check"
                        onClick={() =>
                          void persistTask(
                            task,
                            { status: done ? "open" : "done" },
                            done
                              ? `${task.title} marked open.`
                              : `${task.title} marked done.`,
                          )
                        }
                        disabled={busyTaskId !== null}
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
                      {done && <span className="status-chip status-chip--archived">Done</span>}
                    </div>
                    <button
                      type="button"
                      className="btn btn-ghost btn-ghost--danger btn-sm"
                      onClick={() => {
                        setConfirmError(null);
                        setConfirmingRemove(task);
                      }}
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

                  <div className="project-task__assignments">
                    <div className="project-task__assignments-head">
                      <span className="project-task__assignments-label">Assigned</span>
                      <span className="project-task__assignments-count">
                        {assignments.length} {countUnit}
                      </span>
                    </div>

                    {assignments.length === 0 ? (
                      <p className="project-task__unassigned">Nobody assigned yet.</p>
                    ) : (
                      <ul
                        className="project-task__people"
                        aria-label={`People assigned to ${task.title}`}
                      >
                        {assignments.map((assignment, index) => {
                          const rowNumber = index + 1;
                          const removeLabel =
                            assignment.person?.name ??
                            assignment.role?.title ??
                            `assignment ${rowNumber}`;
                          return (
                            <li key={index} className="project-task__person">
                              {assignment.person ? (
                                <Avatar name={assignment.person.name} size="sm" />
                              ) : (
                                <span className="project-task__person-empty" aria-hidden="true">
                                  ?
                                </span>
                              )}
                              <select
                                className="project-task__person-select"
                                aria-label={`Person for ${task.title} assignment ${rowNumber}`}
                                value={assignment.personId ?? ""}
                                disabled={busyTaskId !== null}
                                onChange={(event) => {
                                  const nextPersonId =
                                    event.target.value === "" ? null : event.target.value;
                                  void persistAssignments(
                                    task,
                                    taskAssignments.map((entry, entryIndex) =>
                                      entryIndex === index
                                        ? { ...entry, personId: nextPersonId }
                                        : entry,
                                    ),
                                    `${task.title} assignments updated.`,
                                  );
                                }}
                              >
                                <option value="">No person</option>
                                {assignment.personId && !assignment.person && (
                                  <option value={assignment.personId}>
                                    Missing person
                                  </option>
                                )}
                                {people
                                  .filter(
                                    (person) =>
                                      person.id === assignment.personId ||
                                      !assignedPersonIds.has(person.id),
                                  )
                                  .map((person) => (
                                    <option key={person.id} value={person.id}>
                                      {person.name}
                                    </option>
                                  ))}
                              </select>
                              <select
                                className="project-task__role-select"
                                aria-label={`Role for ${task.title} assignment ${rowNumber}`}
                                value={assignment.roleId ?? ""}
                                disabled={busyTaskId !== null || project.roles.length === 0}
                                onChange={(event) => {
                                  const nextRoleId =
                                    event.target.value === "" ? null : event.target.value;
                                  void persistAssignments(
                                    task,
                                    taskAssignments.map((entry, entryIndex) =>
                                      entryIndex === index
                                        ? { ...entry, roleId: nextRoleId }
                                        : entry,
                                    ),
                                    `${task.title} assignments updated.`,
                                  );
                                }}
                              >
                                <option value="">No role</option>
                                {project.roles.map((role) => (
                                  <option key={role.id} value={role.id}>
                                    {role.title}
                                  </option>
                                ))}
                              </select>
                              <button
                                type="button"
                                className="project-task__remove-assignment"
                                aria-label={`Remove ${removeLabel} from ${task.title}`}
                                disabled={busyTaskId !== null}
                                onClick={() => {
                                  void persistAssignments(
                                    task,
                                    taskAssignments.filter(
                                      (_entry, entryIndex) => entryIndex !== index,
                                    ),
                                    `${task.title} assignments updated.`,
                                  );
                                }}
                              >
                                <span aria-hidden="true">×</span>
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                    )}

                    <select
                      className="project-task__add-person"
                      aria-label={`Add person to ${task.title}`}
                      value=""
                      disabled={busyTaskId !== null || availablePeople.length === 0}
                      onChange={(event) => {
                        const personId = event.target.value;
                        if (personId === "") {
                          return;
                        }
                        const role = project.roles.find((entry) =>
                          projectRolePersonIds(entry).includes(personId),
                        );
                        void persistAssignments(
                          task,
                          [...taskAssignments, { personId, roleId: role?.id ?? null }],
                          `${task.title} assignments updated.`,
                        );
                      }}
                    >
                      <option value="">
                        {availablePeople.length === 0
                          ? people.length === 0
                            ? "No people in People"
                            : "Everyone assigned"
                          : "+ Add person"}
                      </option>
                      {availablePeople.map((person) => (
                        <option key={person.id} value={person.id}>
                          {person.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {confirmingRemove && (
        <ConfirmDialog
          title={`Remove ${confirmingRemove.title}?`}
          description="This removes the task from the project and its calendar. It cannot be undone."
          confirmLabel={`Yes, remove ${confirmingRemove.title}`}
          busyLabel="Removing…"
          busy={removingId === confirmingRemove.id}
          error={confirmError}
          onConfirm={() => void handleRemove(confirmingRemove)}
          onCancel={() => {
            setConfirmingRemove(null);
            setConfirmError(null);
          }}
        />
      )}
    </div>
  );
}
