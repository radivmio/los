"use client";

import { useEffect, useId, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { ApiError, addProjectTaskRequest, type AddProjectTaskInput } from "@/lib/client/projects-api";
import type { Person } from "@/lib/domain/person";
import { projectRolePersonIds, type Project, type ProjectRole } from "@/lib/domain/project";
import type { Task } from "@/lib/domain/task";

interface DelegateTaskDialogProps {
  task: Task;
  projects: Project[];
  people: Person[];
  onClose: () => void;
  onDelegated: (project: Project, updatedProject: Project) => void;
}

interface DelegateErrors {
  projectId?: string;
  people?: string;
}

/**
 * Moves an inbox task onto a project. The user picks a project and one or
 * more people; every chosen person is bound to the first role they hold on
 * that project (or left role-less when they hold none).
 */
export function DelegateTaskDialog({
  task,
  projects,
  people,
  onClose,
  onDelegated,
}: DelegateTaskDialogProps) {
  const titleId = useId();
  const descriptionId = useId();
  const projectErrorId = useId();
  const peopleErrorId = useId();
  const projectSelectId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const projectSelectRef = useRef<HTMLSelectElement>(null);

  const [projectId, setProjectId] = useState("");
  const [selectedPersonIds, setSelectedPersonIds] = useState<string[]>([]);
  const [errors, setErrors] = useState<DelegateErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const previouslyFocused =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    projectSelectRef.current?.focus();
    return () => {
      previouslyFocused?.focus();
    };
  }, []);

  const selectedProject = useMemo(
    () => projects.find((project) => project.id === projectId) ?? null,
    [projects, projectId],
  );
  const rolesByPerson = useMemo(() => {
    const roles = new Map<string, ProjectRole[]>();
    if (!selectedProject) {
      return roles;
    }
    for (const role of selectedProject.roles) {
      for (const personId of projectRolePersonIds(role)) {
        const held = roles.get(personId);
        if (held) {
          held.push(role);
        } else {
          roles.set(personId, [role]);
        }
      }
    }
    return roles;
  }, [selectedProject]);

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === "Escape" && !busy) {
      event.preventDefault();
      onClose();
      return;
    }
    if (event.key !== "Tab") {
      return;
    }
    const focusable = dialogRef.current?.querySelectorAll<HTMLElement>(
      'button:not(:disabled), [href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])',
    );
    if (!focusable || focusable.length === 0) {
      event.preventDefault();
      return;
    }
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  function togglePerson(personId: string) {
    setSelectedPersonIds((previous) =>
      previous.includes(personId)
        ? previous.filter((id) => id !== personId)
        : [...previous, personId],
    );
    setErrors((previous) => {
      if (!previous.people) {
        return previous;
      }
      const next = { ...previous };
      delete next.people;
      return next;
    });
    setFormError(null);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) {
      return;
    }
    setFormError(null);
    const nextErrors: DelegateErrors = {};
    if (projectId === "" || !selectedProject) {
      nextErrors.projectId = "Choose a project.";
    }
    const chosen = people.filter((person) => selectedPersonIds.includes(person.id));
    if (chosen.length === 0) {
      nextErrors.people = "Choose at least one person.";
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0 || !selectedProject) {
      return;
    }

    const assignees = chosen.map((person) => ({
      personId: person.id,
      roleId: rolesByPerson.get(person.id)?.[0]?.id ?? null,
    }));
    const [primary, ...extras] = assignees;
    const input: AddProjectTaskInput = {
      title: task.title,
      tags: [...task.tags],
      timeMinutes: task.timeMinutes,
      energy: task.energy,
      dueDate: task.dueDate,
      status: task.status,
      roleId: primary.roleId,
      assigneeId: primary.personId,
      ...(extras.length > 0 ? { extraAssignments: extras } : {}),
      fromTaskId: task.id,
    };

    setBusy(true);
    try {
      const updated = await addProjectTaskRequest(selectedProject.id, input);
      onDelegated(selectedProject, updated);
    } catch (error) {
      if (error instanceof ApiError) {
        const fieldMessages = Object.values(error.fields);
        const nextFieldErrors: DelegateErrors = {};
        if (error.fields.projectId) {
          nextFieldErrors.projectId = error.fields.projectId;
        }
        if (error.fields.people || error.fields.assignees) {
          nextFieldErrors.people = error.fields.people ?? error.fields.assignees;
        }
        setErrors(nextFieldErrors);
        setFormError(
          Object.keys(nextFieldErrors).length > 0
            ? null
            : fieldMessages[0] ?? error.message,
        );
      } else {
        setFormError("Could not delegate this task. Try again.");
      }
      setBusy(false);
    }
  }

  return (
    <div className="confirm-backdrop">
      <div
        ref={dialogRef}
        className="card delegate-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
        onKeyDown={handleKeyDown}
      >
        <div>
          <p className="eyebrow">Delegate task</p>
          <h2 id={titleId}>Delegate {task.title}</h2>
          <p id={descriptionId} className="delegate-dialog__desc">
            Choose a project and one or more people. Each person is bound to the role
            they first hold on that project.
          </p>
        </div>

        <form
          className="delegate-form form-stack"
          aria-label={`Delegate ${task.title}`}
          onSubmit={handleSubmit}
          noValidate
        >
          <div className="field">
            <label htmlFor={projectSelectId}>Project</label>
            <select
              ref={projectSelectRef}
              id={projectSelectId}
              name="projectId"
              value={projectId}
              onChange={(event) => {
                setProjectId(event.target.value);
                setErrors((previous) => {
                  if (!previous.projectId) {
                    return previous;
                  }
                  const next = { ...previous };
                  delete next.projectId;
                  return next;
                });
                setFormError(null);
              }}
              disabled={busy || projects.length === 0}
              aria-invalid={Boolean(errors.projectId)}
              aria-describedby={errors.projectId ? projectErrorId : undefined}
            >
              <option value="">Choose a project…</option>
              {projects.map((project) => (
                <option key={project.id} value={project.id}>
                  {project.name}
                </option>
              ))}
            </select>
            {errors.projectId && (
              <p className="field-error" id={projectErrorId}>
                {errors.projectId}
              </p>
            )}
            {projects.length === 0 && (
              <p className="field__hint">
                Create a project first to delegate this task.
              </p>
            )}
          </div>

          <fieldset
            className="delegate-people"
            aria-describedby={errors.people ? peopleErrorId : undefined}
          >
            <legend>People</legend>
            {people.length === 0 ? (
              <p className="field__hint">
                Add people in People first to delegate this task.
              </p>
            ) : (
              <ul className="delegate-people__list">
                {people.map((person) => {
                  const heldRoles = selectedProject
                    ? rolesByPerson.get(person.id) ?? []
                    : [];
                  return (
                    <li key={person.id} className="delegate-people__row">
                      <label className="delegate-people__option">
                        <input
                          type="checkbox"
                          checked={selectedPersonIds.includes(person.id)}
                          onChange={() => togglePerson(person.id)}
                          disabled={busy}
                        />
                        <span className="delegate-people__name">{person.name}</span>
                      </label>
                      {selectedProject &&
                        (heldRoles.length > 0 ? (
                          <span className="delegate-people__roles">
                            {heldRoles.map((role) => (
                              <span key={role.id} className="role-chip">
                                {role.title}
                              </span>
                            ))}
                          </span>
                        ) : (
                          <span className="delegate-people__norole">No project role</span>
                        ))}
                    </li>
                  );
                })}
              </ul>
            )}
            {errors.people && (
              <p className="field-error" id={peopleErrorId}>
                {errors.people}
              </p>
            )}
          </fieldset>

          {formError && (
            <p className="form-alert" role="alert">
              {formError}
            </p>
          )}

          <div className="confirm__actions delegate-dialog__actions">
            <button
              type="button"
              className="btn btn-ghost"
              onClick={onClose}
              disabled={busy}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={busy || projects.length === 0 || people.length === 0}
            >
              {busy ? "Delegating…" : "Delegate task"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
