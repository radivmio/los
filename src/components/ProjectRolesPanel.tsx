"use client";

import { useMemo, useRef, useState, type FormEvent } from "react";
import {
  ApiError,
  addProjectRoleRequest,
  removeProjectRoleRequest,
  updateProjectRoleRequest,
} from "@/lib/client/projects-api";
import { ValidationError } from "@/lib/domain/errors";
import type { Person } from "@/lib/domain/person";
import {
  PROJECT_ROLE_NOTES_MAX_LENGTH,
  PROJECT_ROLE_TITLE_MAX_LENGTH,
  parseProjectRoleDraft,
  projectRolePersonIds,
  projectTaskAssignments,
  type Project,
  type ProjectRole,
  type ProjectRoleDraft,
} from "@/lib/domain/project";
import { Avatar } from "./Avatar";
import { ConfirmDialog } from "./ConfirmDialog";

interface ProjectRolesPanelProps {
  project: Project;
  people: Person[];
  onProjectChange: (project: Project) => void;
}

interface RoleEditState {
  roleId: string;
  title: string;
  notes: string;
  personIds: string[];
  errors: Record<string, string>;
  formError: string | null;
}

function toggleId(ids: readonly string[], id: string): string[] {
  return ids.includes(id) ? ids.filter((entry) => entry !== id) : [...ids, id];
}

interface RolePeoplePickerProps {
  legend: string;
  people: Person[];
  selectedIds: readonly string[];
  error?: string;
  errorId: string;
  disabled?: boolean;
  onToggle: (personId: string) => void;
}

function RolePeoplePicker({
  legend,
  people,
  selectedIds,
  error,
  errorId,
  disabled = false,
  onToggle,
}: RolePeoplePickerProps) {
  const missingIds = selectedIds.filter(
    (personId) => !people.some((person) => person.id === personId),
  );

  return (
    <fieldset
      className="role-people-picker"
      aria-describedby={error ? errorId : undefined}
    >
      <legend>
        {legend} <span className="field__optional">optional</span>
      </legend>

      {people.length > 0 && (
        <ul className="role-people__list">
          {people.map((person) => {
            const checked = selectedIds.includes(person.id);
            return (
              <li key={person.id}>
                <label
                  className={`role-people__option${
                    checked ? " role-people__option--selected" : ""
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => onToggle(person.id)}
                    disabled={disabled}
                  />
                  <Avatar name={person.name} size="sm" />
                  <span className="role-people__text">
                    <span className="role-people__name">{person.name}</span>
                    <span className="role-people__role">{person.role}</span>
                  </span>
                </label>
              </li>
            );
          })}
        </ul>
      )}

      {missingIds.length > 0 && (
        <ul className="role-people__list" aria-label="People no longer in People">
          {missingIds.map((personId) => (
            <li key={personId}>
              <label className="role-people__option role-people__option--missing">
                <input
                  type="checkbox"
                  checked
                  onChange={() => onToggle(personId)}
                  disabled={disabled}
                />
                <span className="role-people__missing-avatar" aria-hidden="true">
                  ?
                </span>
                <span className="role-people__text">
                  <span className="role-people__name">Missing person</span>
                  <span className="role-people__role">
                    No longer in People · {personId}
                  </span>
                </span>
              </label>
            </li>
          ))}
        </ul>
      )}

      {people.length === 0 && missingIds.length === 0 && (
        <p className="field__hint">
          Add people in People first to assign a role to someone.
        </p>
      )}

      {error && (
        <p className="field-error" id={errorId}>
          {error}
        </p>
      )}
    </fieldset>
  );
}

export function ProjectRolesPanel({
  project,
  people,
  onProjectChange,
}: ProjectRolesPanelProps) {
  const [title, setTitle] = useState("");
  const [notes, setNotes] = useState("");
  const [personIds, setPersonIds] = useState<string[]>([]);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [busyRoleId, setBusyRoleId] = useState<string | null>(null);
  const [editing, setEditing] = useState<RoleEditState | null>(null);
  const [confirmingRemove, setConfirmingRemove] = useState<ProjectRole | null>(null);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [confirmError, setConfirmError] = useState<string | null>(null);
  const titleInputRef = useRef<HTMLInputElement>(null);

  const personById = useMemo(
    () => new Map(people.map((person) => [person.id, person])),
    [people],
  );
  const assignedPeople = new Set<string>();
  for (const role of project.roles) {
    for (const personId of projectRolePersonIds(role)) {
      assignedPeople.add(personId);
    }
  }
  const taskCountByRole = new Map<string, number>();
  for (const task of project.tasks) {
    const roleIds = new Set<string>();
    for (const assignment of projectTaskAssignments(task)) {
      if (assignment.roleId) {
        roleIds.add(assignment.roleId);
      }
    }
    for (const roleId of roleIds) {
      taskCountByRole.set(roleId, (taskCountByRole.get(roleId) ?? 0) + 1);
    }
  }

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

  function toggleAddPerson(personId: string) {
    setPersonIds((previous) => toggleId(previous, personId));
    clearFieldError("personIds");
    setStatusMessage(null);
  }

  function toggleEditPerson(personId: string) {
    setEditing((current) => {
      if (!current) {
        return current;
      }
      return {
        ...current,
        personIds: toggleId(current.personIds, personId),
        errors: { ...current.errors, personIds: "" },
        formError: null,
      };
    });
  }

  async function handleAddSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) {
      return;
    }
    setFormError(null);
    setStatusMessage(null);

    let draft: ProjectRoleDraft;
    try {
      draft = parseProjectRoleDraft({
        title,
        notes,
        personIds,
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
      const updated = await addProjectRoleRequest(project.id, draft);
      onProjectChange(updated);
      setTitle("");
      setNotes("");
      setPersonIds([]);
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
        setFormError("Could not add this role. Try again.");
      }
    } finally {
      setSubmitting(false);
    }
  }

  function startEditing(role: ProjectRole) {
    setEditing({
      roleId: role.id,
      title: role.title,
      notes: role.notes,
      personIds: projectRolePersonIds(role),
      errors: {},
      formError: null,
    });
  }

  async function handleEditSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editing) {
      return;
    }
    const role = project.roles.find((entry) => entry.id === editing.roleId);
    if (!role) {
      setEditing(null);
      return;
    }

    let draft: ProjectRoleDraft;
    try {
      draft = parseProjectRoleDraft({
        title: editing.title,
        notes: editing.notes,
        personIds: editing.personIds,
      });
    } catch (error) {
      if (error instanceof ValidationError) {
        setEditing({ ...editing, errors: error.fields, formError: null });
        return;
      }
      throw error;
    }

    setEditing({ ...editing, errors: {}, formError: null });
    if (busyRoleId !== null) {
      return;
    }
    setBusyRoleId(role.id);
    setStatusMessage(null);
    try {
      const updated = await updateProjectRoleRequest(project.id, role.id, draft);
      onProjectChange(updated);
      setEditing(null);
      setStatusMessage(`${draft.title} updated.`);
    } catch (error) {
      if (error instanceof ApiError) {
        setEditing((current) =>
          current
            ? {
                ...current,
                errors: error.fields,
                formError:
                  Object.keys(error.fields).length === 0 ? error.message : null,
              }
            : current,
        );
      } else {
        setEditing((current) =>
          current
            ? { ...current, formError: "Could not update this role. Try again." }
            : current,
        );
      }
    } finally {
      setBusyRoleId(null);
    }
  }

  async function handleRemove(role: ProjectRole) {
    if (removingId !== null) {
      return;
    }
    setRemovingId(role.id);
    setConfirmError(null);
    setStatusMessage(null);
    try {
      const updated = await removeProjectRoleRequest(project.id, role.id);
      onProjectChange(updated);
      setConfirmingRemove(null);
      setStatusMessage(`${role.title} removed. Tasks keep their assigned person.`);
    } catch (error) {
      setConfirmError(
        error instanceof ApiError ? error.message : "Could not remove this role. Try again.",
      );
    } finally {
      setRemovingId(null);
    }
  }

  return (
    <div className="project-roles">
      <section className="card project-add-panel" aria-labelledby="project-add-role-heading">
        <p className="eyebrow">New role</p>
        <h2 id="project-add-role-heading">Add a role</h2>
        <p className="card-subtitle">
          Name the seat, then assign any number of people to it. Tasks can belong to the
          role too.
        </p>

        <form onSubmit={handleAddSubmit} noValidate className="form-stack">
          <div className="field">
            <label htmlFor="project-role-title">Role title</label>
            <input
              id="project-role-title"
              ref={titleInputRef}
              name="title"
              type="text"
              value={title}
              onChange={(event) => {
                setTitle(event.target.value);
                clearFieldError("title");
                setStatusMessage(null);
              }}
              placeholder="e.g. Project lead"
              autoComplete="off"
              maxLength={PROJECT_ROLE_TITLE_MAX_LENGTH}
              aria-invalid={Boolean(fieldErrors.title)}
              aria-describedby={fieldErrors.title ? "project-role-title-error" : undefined}
            />
            {fieldErrors.title && (
              <p className="field-error" id="project-role-title-error">
                {fieldErrors.title}
              </p>
            )}
          </div>

          <RolePeoplePicker
            legend="Assigned people"
            people={people}
            selectedIds={personIds}
            error={fieldErrors.personIds}
            errorId="project-role-people-error"
            onToggle={toggleAddPerson}
          />

          <div className="field">
            <label htmlFor="project-role-notes">
              Notes <span className="field__optional">optional</span>
            </label>
            <textarea
              id="project-role-notes"
              name="notes"
              value={notes}
              onChange={(event) => {
                setNotes(event.target.value);
                clearFieldError("notes");
                setStatusMessage(null);
              }}
              placeholder="What this role owns on the project"
              maxLength={PROJECT_ROLE_NOTES_MAX_LENGTH}
              aria-invalid={Boolean(fieldErrors.notes)}
              aria-describedby={fieldErrors.notes ? "project-role-notes-error" : undefined}
            />
            {fieldErrors.notes && (
              <p className="field-error" id="project-role-notes-error">
                {fieldErrors.notes}
              </p>
            )}
          </div>

          {formError && (
            <p className="form-alert" role="alert">
              {formError}
            </p>
          )}

          <button type="submit" className="btn btn-primary" disabled={submitting}>
            {submitting ? "Adding…" : "Add role"}
          </button>
          <p className="form-status" role="status" aria-live="polite">
            {statusMessage}
          </p>
        </form>
      </section>

      <section className="project-role-list-panel" aria-labelledby="project-role-list-heading">
        <div className="project-panel-head">
          <div>
            <p className="eyebrow">Project roles</p>
            <h2 id="project-role-list-heading">Roles &amp; people</h2>
          </div>
          <p className="project-panel-head__meta">
            {project.roles.length} {project.roles.length === 1 ? "role" : "roles"} ·{" "}
            {assignedPeople.size} {assignedPeople.size === 1 ? "person" : "people"} assigned
          </p>
        </div>

        {project.roles.length === 0 ? (
          <div className="card empty">
            <p className="empty__title">No roles on this project yet</p>
            <p className="empty__text">
              Add roles like lead, designer, or coordinator and assign each one to one or
              more people from People.
            </p>
          </div>
        ) : (
          <ul className="project-role-list" aria-label="Project roles">
            {project.roles.map((role) => {
              const rolePersonIds = projectRolePersonIds(role);
              const busy = busyRoleId === role.id;
              const isEditing = editing?.roleId === role.id;
              const taskCount = taskCountByRole.get(role.id) ?? 0;
              return (
                <li key={role.id} className="card project-role-card">
                  {isEditing && editing ? (
                    <form
                      className="project-role-edit form-stack"
                      onSubmit={handleEditSubmit}
                      noValidate
                    >
                      <div className="field">
                        <label htmlFor={`edit-role-title-${role.id}`}>Role title</label>
                        <input
                          id={`edit-role-title-${role.id}`}
                          name="title"
                          type="text"
                          autoComplete="off"
                          value={editing.title}
                          maxLength={PROJECT_ROLE_TITLE_MAX_LENGTH}
                          onChange={(event) =>
                            setEditing({
                              ...editing,
                              title: event.target.value,
                              errors: { ...editing.errors, title: "" },
                            })
                          }
                          aria-invalid={Boolean(editing.errors.title)}
                        />
                        {editing.errors.title && (
                          <p className="field-error">{editing.errors.title}</p>
                        )}
                      </div>

                      <RolePeoplePicker
                        legend="Assigned people"
                        people={people}
                        selectedIds={editing.personIds}
                        error={editing.errors.personIds}
                        errorId={`edit-role-people-error-${role.id}`}
                        disabled={busy}
                        onToggle={toggleEditPerson}
                      />

                      <div className="field">
                        <label htmlFor={`edit-role-notes-${role.id}`}>
                          Notes <span className="field__optional">optional</span>
                        </label>
                        <textarea
                          id={`edit-role-notes-${role.id}`}
                          name="notes"
                          value={editing.notes}
                          maxLength={PROJECT_ROLE_NOTES_MAX_LENGTH}
                          onChange={(event) =>
                            setEditing({
                              ...editing,
                              notes: event.target.value,
                              errors: { ...editing.errors, notes: "" },
                            })
                          }
                          aria-invalid={Boolean(editing.errors.notes)}
                        />
                        {editing.errors.notes && (
                          <p className="field-error">{editing.errors.notes}</p>
                        )}
                      </div>
                      {editing.formError && (
                        <p className="form-alert" role="alert">
                          {editing.formError}
                        </p>
                      )}
                      <div className="project-role-card__actions">
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => setEditing(null)}
                          disabled={busy}
                        >
                          Cancel
                        </button>
                        <button type="submit" className="btn btn-primary btn-sm" disabled={busy}>
                          {busy ? "Saving…" : "Save role"}
                        </button>
                      </div>
                    </form>
                  ) : (
                    <>
                      <div className="project-role-card__head">
                        <div className="project-role-card__title">
                          <h3>{role.title}</h3>
                          <span className="role-chip">
                            {taskCount} {taskCount === 1 ? "task" : "tasks"}
                          </span>
                        </div>
                        <div className="project-role-card__actions">
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            onClick={() => startEditing(role)}
                            disabled={busyRoleId !== null}
                            aria-label={`Edit ${role.title}`}
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            className="btn btn-ghost btn-ghost--danger btn-sm"
                            onClick={() => {
                              setConfirmError(null);
                              setConfirmingRemove(role);
                            }}
                            disabled={busyRoleId !== null}
                            aria-label={`Remove ${role.title}`}
                          >
                            Remove
                          </button>
                        </div>
                      </div>

                      {role.notes.length > 0 && (
                        <p className="project-role-card__notes">{role.notes}</p>
                      )}

                      <div className="project-role-card__assignee">
                        {rolePersonIds.length > 0 ? (
                          <div className="project-role-card__people">
                            {rolePersonIds.map((personId) => {
                              const person = personById.get(personId);
                              return person ? (
                                <div key={personId} className="project-role-card__person-row">
                                  <Avatar name={person.name} size="sm" />
                                  <div>
                                    <p className="project-role-card__person">{person.name}</p>
                                    <p className="project-role-card__person-role">
                                      {person.role}
                                    </p>
                                  </div>
                                </div>
                              ) : (
                                <div key={personId} className="project-role-card__person-row">
                                  <p className="project-role-card__unassigned">
                                    Assigned person is no longer in People.
                                  </p>
                                </div>
                              );
                            })}
                          </div>
                        ) : (
                          <p className="project-role-card__unassigned">Unassigned</p>
                        )}
                      </div>
                    </>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {confirmingRemove && (
        <ConfirmDialog
          title={`Remove ${confirmingRemove.title}?`}
          description="This removes the role from the project. Tasks that used it stay, keep their assigned person, and become unlinked from a role."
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
