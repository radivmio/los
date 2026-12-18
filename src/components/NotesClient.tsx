"use client";

import { useRouter } from "next/navigation";
import { useMemo, useRef, useState, type FormEvent } from "react";
import {
  ApiError,
  createNoteRequest,
  deleteNoteRequest,
  updateNoteRequest,
} from "@/lib/client/notes-api";
import { ValidationError } from "@/lib/domain/errors";
import {
  NOTE_BODY_MAX_LENGTH,
  NOTE_MAX_TAGS,
  NOTE_TAG_MAX_LENGTH,
  compareStickyNotes,
  parseNoteDraft,
  type StickyNote,
} from "@/lib/domain/note";
import { avatarTone, formatDate } from "@/lib/format";
import { ConfirmDialog } from "./ConfirmDialog";

interface NotesClientProps {
  initialNotes: StickyNote[];
}

function sortNotes(notes: StickyNote[]): StickyNote[] {
  return [...notes].sort(compareStickyNotes);
}

function previewOf(body: string): string {
  const singleLine = body.replace(/\s+/g, " ").trim();
  return singleLine.length > 32 ? `${singleLine.slice(0, 32)}…` : singleLine;
}

export function NotesClient({ initialNotes }: NotesClientProps) {
  const router = useRouter();
  const [notes, setNotes] = useState<StickyNote[]>(() => sortNotes(initialNotes));
  const [body, setBody] = useState("");
  const [tagsInput, setTagsInput] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [query, setQuery] = useState("");
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [confirmingRemove, setConfirmingRemove] = useState<StickyNote | null>(null);
  const [removeError, setRemoveError] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editBody, setEditBody] = useState("");
  const [editTags, setEditTags] = useState("");
  const [editErrors, setEditErrors] = useState<Record<string, string>>({});
  const [editError, setEditError] = useState<string | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);
  const bodyInputRef = useRef<HTMLTextAreaElement>(null);

  const tagCount = useMemo(() => {
    const tags = new Set<string>();
    for (const note of notes) {
      for (const tag of note.tags) {
        tags.add(tag);
      }
    }
    return tags.size;
  }, [notes]);

  const filteredNotes = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (needle.length === 0) {
      return notes;
    }
    return notes.filter(
      (note) =>
        note.body.toLowerCase().includes(needle) ||
        note.tags.some((tag) => tag.includes(needle)),
    );
  }, [notes, query]);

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

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) {
      return;
    }
    setFormError(null);
    setStatusMessage(null);
    setRemoveError(null);

    let draft;
    try {
      draft = parseNoteDraft({ body, tags: tagsInput });
    } catch (error) {
      if (error instanceof ValidationError) {
        setFieldErrors(error.fields);
        return;
      }
      throw error;
    }

    setSubmitting(true);
    try {
      const note = await createNoteRequest(draft);
      setNotes((previous) => sortNotes([...previous, note]));
      setBody("");
      setTagsInput("");
      setFieldErrors({});
      setStatusMessage("Note added to the board.");
      bodyInputRef.current?.focus();
      router.refresh();
    } catch (error) {
      if (error instanceof ApiError) {
        setFieldErrors(error.fields);
        if (Object.keys(error.fields).length === 0) {
          setFormError(error.message);
        }
      } else {
        setFormError("Could not add this note. Try again.");
      }
    } finally {
      setSubmitting(false);
    }
  }

  function startEdit(note: StickyNote) {
    setEditingId(note.id);
    setEditBody(note.body);
    setEditTags(note.tags.join(", "));
    setEditErrors({});
    setEditError(null);
    setRemoveError(null);
    setStatusMessage(null);
  }

  function cancelEdit() {
    setEditingId(null);
    setEditBody("");
    setEditTags("");
    setEditErrors({});
    setEditError(null);
  }

  async function handleSaveEdit(event: FormEvent<HTMLFormElement>, note: StickyNote) {
    event.preventDefault();
    if (savingEdit) {
      return;
    }
    setEditError(null);
    setRemoveError(null);
    setStatusMessage(null);

    let draft;
    try {
      draft = parseNoteDraft({ body: editBody, tags: editTags });
    } catch (error) {
      if (error instanceof ValidationError) {
        setEditErrors(error.fields);
        return;
      }
      throw error;
    }

    setSavingEdit(true);
    try {
      const updated = await updateNoteRequest(note.id, draft);
      setNotes((previous) =>
        sortNotes(previous.map((entry) => (entry.id === note.id ? updated : entry))),
      );
      cancelEdit();
      setStatusMessage("Note updated.");
      router.refresh();
    } catch (error) {
      if (error instanceof ApiError) {
        setEditErrors(error.fields);
        if (Object.keys(error.fields).length === 0) {
          setEditError(error.message);
        }
      } else {
        setEditError("Could not update this note. Try again.");
      }
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleRemove(note: StickyNote): Promise<boolean> {
    if (removingId !== null) {
      return false;
    }
    setRemovingId(note.id);
    setRemoveError(null);
    setStatusMessage(null);
    try {
      await deleteNoteRequest(note.id);
      setNotes((previous) => previous.filter((entry) => entry.id !== note.id));
      if (editingId === note.id) {
        cancelEdit();
      }
      setStatusMessage("Note removed from the board.");
      router.refresh();
      return true;
    } catch (error) {
      setRemoveError(
        error instanceof ApiError ? error.message : "Could not remove this note. Try again.",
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
          <p className="eyebrow">Sticky notes</p>
          <h1>Sticky notes</h1>
          <p className="page-subtitle">
            Quick thoughts on a colorful board. Every note carries the same tags as tasks,
            so you can search and group ideas the same way.
          </p>
        </div>
        <div className="stat-strip" aria-label="Notes summary">
          <div className="stat">
            <span className="stat__value">{notes.length}</span>
            <span className="stat__label">{notes.length === 1 ? "note" : "notes"}</span>
          </div>
          <div className="stat">
            <span className="stat__value">{tagCount}</span>
            <span className="stat__label">{tagCount === 1 ? "tag" : "tags"}</span>
          </div>
        </div>
      </header>

      <div className="notes-layout">
        <section className="card add-card" aria-labelledby="add-note-heading">
          <p className="eyebrow">New note</p>
          <h2 id="add-note-heading">Add a sticky note</h2>
          <p className="card-subtitle">
            Write it down now and tag it so it is easy to find later.
          </p>

          <form onSubmit={handleSubmit} noValidate className="form-stack">
            <div className="field">
              <label htmlFor="note-body">Note</label>
              <textarea
                id="note-body"
                ref={bodyInputRef}
                name="body"
                rows={4}
                value={body}
                onChange={(event) => {
                  setBody(event.target.value);
                  clearFieldError("body");
                  setStatusMessage(null);
                }}
                placeholder="e.g. Ask the landlord about the boiler receipt"
                maxLength={NOTE_BODY_MAX_LENGTH}
                aria-invalid={Boolean(fieldErrors.body)}
                aria-describedby={fieldErrors.body ? "note-body-error" : undefined}
              />
              {fieldErrors.body && (
                <p className="field-error" id="note-body-error">
                  {fieldErrors.body}
                </p>
              )}
            </div>

            <div className="field">
              <label htmlFor="note-tags">Tags</label>
              <input
                id="note-tags"
                name="tags"
                type="text"
                spellCheck={false}
                value={tagsInput}
                onChange={(event) => {
                  setTagsInput(event.target.value);
                  clearFieldError("tags");
                  setStatusMessage(null);
                }}
                placeholder="e.g. home, admin, idea"
                autoComplete="off"
                maxLength={NOTE_TAG_MAX_LENGTH * NOTE_MAX_TAGS}
                aria-invalid={Boolean(fieldErrors.tags)}
                aria-describedby={fieldErrors.tags ? "note-tags-error" : "note-tags-hint"}
              />
              <p className="field__hint" id="note-tags-hint">
                Same tag rules as tasks: comma-separated, lowercase, up to 8 tags.
              </p>
              {fieldErrors.tags && (
                <p className="field-error" id="note-tags-error">
                  {fieldErrors.tags}
                </p>
              )}
            </div>

            {formError && (
              <p className="form-alert" role="alert">
                {formError}
              </p>
            )}

            <button type="submit" className="btn btn-primary btn-block" disabled={submitting}>
              {submitting ? "Adding…" : "Add note"}
            </button>
            <p className="form-status" role="status" aria-live="polite">
              {statusMessage}
            </p>
          </form>
        </section>

        <section className="roster" aria-labelledby="notes-board-heading">
          <div className="roster__head">
            <h2 id="notes-board-heading">Board</h2>
            {notes.length > 0 && (
              <div className="search">
                <label htmlFor="notes-search" className="sr-only">
                  Search notes
                </label>
                <input
                  id="notes-search"
                  name="notes-search"
                  type="search"
                  autoComplete="off"
                  placeholder="Search text or tag"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                />
              </div>
            )}
          </div>

          {notes.length === 0 ? (
            <div className="card empty">
              <p className="empty__title">No notes yet</p>
              <p className="empty__text">
                Jot your first sticky note with some tags and it will land on the board.
              </p>
            </div>
          ) : filteredNotes.length === 0 ? (
            <div className="card empty">
              <p className="empty__title">No matches for “{query.trim()}”</p>
              <p className="empty__text">Try a different word or tag.</p>
              <button type="button" className="btn btn-ghost" onClick={() => setQuery("")}>
                Clear search
              </button>
            </div>
          ) : (
            <ul className="notes-board" aria-label="Sticky notes">
              {filteredNotes.map((note) => {
                const preview = previewOf(note.body);
                const editing = editingId === note.id;
                const tone = avatarTone(note.id) % 4;
                return (
                  <li key={note.id} className={`sticky-note sticky-note--tone-${tone}`}>
                    {editing ? (
                      <form
                        className="form-stack sticky-note__edit"
                        onSubmit={(event) => handleSaveEdit(event, note)}
                        noValidate
                      >
                        <div className="field">
                          <label htmlFor={`note-edit-body-${note.id}`}>Edit note</label>
                          <textarea
                            id={`note-edit-body-${note.id}`}
                            name="editBody"
                            rows={4}
                            value={editBody}
                            onChange={(event) => {
                              setEditBody(event.target.value);
                              clearEditError("body");
                            }}
                            maxLength={NOTE_BODY_MAX_LENGTH}
                            aria-invalid={Boolean(editErrors.body)}
                            aria-describedby={
                              editErrors.body ? `note-edit-body-error-${note.id}` : undefined
                            }
                          />
                          {editErrors.body && (
                            <p
                              className="field-error"
                              id={`note-edit-body-error-${note.id}`}
                            >
                              {editErrors.body}
                            </p>
                          )}
                        </div>
                        <div className="field">
                          <label htmlFor={`note-edit-tags-${note.id}`}>Edit tags</label>
                          <input
                            id={`note-edit-tags-${note.id}`}
                            name="editTags"
                            type="text"
                            spellCheck={false}
                            value={editTags}
                            onChange={(event) => {
                              setEditTags(event.target.value);
                              clearEditError("tags");
                            }}
                            autoComplete="off"
                            maxLength={NOTE_TAG_MAX_LENGTH * NOTE_MAX_TAGS}
                            aria-invalid={Boolean(editErrors.tags)}
                            aria-describedby={
                              editErrors.tags ? `note-edit-tags-error-${note.id}` : undefined
                            }
                          />
                          {editErrors.tags && (
                            <p
                              className="field-error"
                              id={`note-edit-tags-error-${note.id}`}
                            >
                              {editErrors.tags}
                            </p>
                          )}
                        </div>
                        {editError && (
                          <p className="form-alert" role="alert">
                            {editError}
                          </p>
                        )}
                        <div className="sticky-note__actions">
                          <button
                            type="submit"
                            className="btn btn-primary btn-sm"
                            disabled={savingEdit}
                          >
                            {savingEdit ? "Saving…" : "Save note"}
                          </button>
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            onClick={cancelEdit}
                            disabled={savingEdit}
                          >
                            Cancel
                          </button>
                        </div>
                      </form>
                    ) : (
                      <>
                        <div
                          className="tag-list sticky-note__tags"
                          aria-label={`Tags for note: ${preview}`}
                        >
                          {note.tags.map((tag) => (
                            <span key={tag} className="tag-chip">
                              #{tag}
                            </span>
                          ))}
                        </div>
                        <p className="sticky-note__body">{note.body}</p>
                        <div className="sticky-note__footer">
                          <span className="sticky-note__date">
                            Updated {formatDate(note.updatedAt)}
                          </span>
                          <div className="sticky-note__actions">
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              onClick={() => startEdit(note)}
                              disabled={removingId === note.id}
                              aria-label={`Edit note: ${preview}`}
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              className="btn btn-ghost btn-ghost--danger btn-sm"
                              onClick={() => {
                                setRemoveError(null);
                                setStatusMessage(null);
                                setConfirmingRemove(note);
                              }}
                              disabled={removingId === note.id}
                              aria-label={`Remove note: ${preview}`}
                            >
                              {removingId === note.id ? "Removing…" : "Remove"}
                            </button>
                          </div>
                        </div>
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
          title="Remove note?"
          description="This removes the note from your board. It cannot be undone."
          confirmLabel="Yes, remove note"
          busyLabel="Removing…"
          busy={removingId === confirmingRemove.id}
          error={removeError}
          onConfirm={() => void confirmRemove()}
          onCancel={() => {
            setConfirmingRemove(null);
            setRemoveError(null);
          }}
        />
      )}
    </div>
  );
}
