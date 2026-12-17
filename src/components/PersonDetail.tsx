"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useState, type FormEvent } from "react";
import { ApiError, deletePersonRequest, updatePersonRequest } from "@/lib/client/people-api";
import { ValidationError } from "@/lib/domain/errors";
import {
  NAME_MAX_LENGTH,
  ROLE_MAX_LENGTH,
  parsePersonDraft,
  type Person,
  type PersonDraft,
} from "@/lib/domain/person";
import { assess, type Assessment } from "@/lib/domain/rubric";
import { formatDate } from "@/lib/format";
import { AssessmentPanel } from "./AssessmentPanel";
import { Avatar } from "./Avatar";
import { EvaluationForm, type DraftState } from "./EvaluationForm";
import { RubricReference } from "./RubricReference";

interface PersonDetailProps {
  person: Person;
}

export function PersonDetail({ person: initialPerson }: PersonDetailProps) {
  const router = useRouter();
  const [person, setPerson] = useState(initialPerson);

  const [draft, setDraft] = useState<DraftState>({
    assessment: null,
    dirty: false,
    bestSkill: "",
  });
  const [evaluationMessage, setEvaluationMessage] = useState<string | null>(null);

  const [editing, setEditing] = useState(false);
  const [editName, setEditName] = useState(initialPerson.name);
  const [editRole, setEditRole] = useState(initialPerson.role);
  const [editErrors, setEditErrors] = useState<Record<string, string>>({});
  const [editFormError, setEditFormError] = useState<string | null>(null);
  const [savingDetails, setSavingDetails] = useState(false);
  const [detailsMessage, setDetailsMessage] = useState<string | null>(null);

  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const handleSaved = useCallback((updated: Person) => {
    setPerson(updated);
    setEvaluationMessage("Evaluation saved.");
  }, []);

  const handleCleared = useCallback((updated: Person) => {
    setPerson(updated);
    setEvaluationMessage("Evaluation cleared.");
  }, []);

  const handleDraftChange = useCallback((next: DraftState) => {
    setDraft(next);
    if (next.dirty) {
      setEvaluationMessage(null);
    }
  }, []);

  const savedAssessment = person.evaluation ? assess(person.evaluation.scores) : null;
  const showPreview = draft.dirty && draft.assessment !== null;
  const panelAssessment: Assessment | null = showPreview ? draft.assessment : savedAssessment;
  const panelBestSkill = showPreview ? draft.bestSkill : person.evaluation?.bestSkill;
  const panelUpdatedAt = showPreview ? null : (person.evaluation?.updatedAt ?? null);

  function startEditing() {
    setEditName(person.name);
    setEditRole(person.role);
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

    let draftValues: PersonDraft;
    try {
      draftValues = parsePersonDraft({ name: editName, role: editRole });
    } catch (error) {
      if (error instanceof ValidationError) {
        setEditErrors(error.fields);
        return;
      }
      throw error;
    }

    setSavingDetails(true);
    try {
      const updated = await updatePersonRequest(person.id, draftValues);
      setPerson(updated);
      setEditing(false);
      setEditErrors({});
      setDetailsMessage("Details updated.");
    } catch (error) {
      if (error instanceof ApiError) {
        setEditErrors(error.fields);
        setEditFormError(error.message);
      } else {
        setEditFormError("Could not save the details. Try again.");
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
      await deletePersonRequest(person.id);
      router.push("/");
      router.refresh();
    } catch (error) {
      setDeleteError(
        error instanceof ApiError ? error.message : "Could not remove this person. Try again.",
      );
      setDeleting(false);
    }
  }

  return (
    <div className="page">
      <nav className="breadcrumbs" aria-label="Breadcrumb">
        <Link href="/" className="back-link">
          <span aria-hidden="true">←</span> People
        </Link>
      </nav>

      <header className="card detail-header">
        <Avatar name={person.name} size="lg" />
        <div className="detail-header__main">
          <p className="eyebrow">Person</p>
          <h1 className="detail-header__name">{person.name}</h1>
          <div className="detail-header__meta">
            <span className="role-chip">{person.role}</span>
            <span className="detail-header__added">Added {formatDate(person.createdAt)}</span>
          </div>
        </div>
        <div className="detail-header__actions">
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => (editing ? setEditing(false) : startEditing())}
            aria-expanded={editing}
            aria-controls="edit-person-form"
          >
            {editing ? "Close" : "Edit details"}
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-ghost--danger"
            onClick={() => {
              setConfirmingDelete(true);
              setDeleteError(null);
            }}
          >
            Remove person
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
          id="edit-person-form"
          className="card inline-edit"
          onSubmit={handleEditSubmit}
          noValidate
          aria-label="Edit person details"
        >
          <div className="field">
            <label htmlFor="edit-name">Name</label>
            <input
              id="edit-name"
              name="name"
              type="text"
              value={editName}
              onChange={(event) => {
                setEditName(event.target.value);
                setEditErrors((previous) => {
                  if (!("name" in previous)) return previous;
                  const next = { ...previous };
                  delete next.name;
                  return next;
                });
              }}
              maxLength={NAME_MAX_LENGTH}
              aria-invalid={Boolean(editErrors.name)}
              aria-describedby={editErrors.name ? "edit-name-error" : undefined}
            />
            {editErrors.name && (
              <p className="field-error" id="edit-name-error">
                {editErrors.name}
              </p>
            )}
          </div>
          <div className="field">
            <label htmlFor="edit-role">Role</label>
            <input
              id="edit-role"
              name="role"
              type="text"
              value={editRole}
              onChange={(event) => {
                setEditRole(event.target.value);
                setEditErrors((previous) => {
                  if (!("role" in previous)) return previous;
                  const next = { ...previous };
                  delete next.role;
                  return next;
                });
              }}
              maxLength={ROLE_MAX_LENGTH}
              aria-invalid={Boolean(editErrors.role)}
              aria-describedby={editErrors.role ? "edit-role-error" : undefined}
            />
            {editErrors.role && (
              <p className="field-error" id="edit-role-error">
                {editErrors.role}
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
        <div
          className="card confirm"
          role="alertdialog"
          aria-labelledby="confirm-title"
          aria-describedby="confirm-desc"
        >
          <div>
            <h2 id="confirm-title">Remove {person.name}?</h2>
            <p id="confirm-desc">
              This deletes their details and any saved evaluation. It cannot be undone.
            </p>
            {deleteError && (
              <p className="form-alert" role="alert">
                {deleteError}
              </p>
            )}
          </div>
          <div className="confirm__actions">
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => {
                setConfirmingDelete(false);
                setDeleteError(null);
              }}
              disabled={deleting}
            >
              Cancel
            </button>
            <button
              type="button"
              className="btn btn-danger"
              onClick={handleDelete}
              disabled={deleting}
            >
              {deleting ? "Removing…" : `Yes, remove ${person.name}`}
            </button>
          </div>
        </div>
      )}

      <div className="detail-grid">
        <div className="detail-main">
          <EvaluationForm
            key={person.evaluation?.updatedAt ?? "unsaved"}
            personId={person.id}
            saved={person.evaluation}
            statusMessage={evaluationMessage}
            onSaved={handleSaved}
            onCleared={handleCleared}
            onDraftChange={handleDraftChange}
          />
        </div>
        <aside className="detail-side" aria-label="Assessment and rubric">
          <div className="detail-side__sticky">
            <AssessmentPanel
              assessment={panelAssessment}
              pending={showPreview}
              bestSkill={panelBestSkill}
              updatedAt={panelUpdatedAt}
            />
            <RubricReference />
          </div>
        </aside>
      </div>
    </div>
  );
}
