import { randomUUID } from "node:crypto";
import type { NoteRepository } from "../data/notes-repository";
import { getNoteRepository } from "../data/notes-store";
import { NotFoundError } from "../domain/errors";
import { compareStickyNotes, parseNoteDraft, type StickyNote } from "../domain/note";

export async function listNotes(
  repository: NoteRepository = getNoteRepository(),
): Promise<StickyNote[]> {
  const notes = await repository.list();
  return [...notes].sort(compareStickyNotes);
}

export async function findNote(
  id: string,
  repository: NoteRepository = getNoteRepository(),
): Promise<StickyNote | null> {
  return repository.get(id);
}

export async function getNote(
  id: string,
  repository: NoteRepository = getNoteRepository(),
): Promise<StickyNote> {
  const note = await repository.get(id);
  if (!note) {
    throw new NotFoundError("Note not found.");
  }
  return note;
}

export async function createNote(
  input: unknown,
  now: Date = new Date(),
  repository: NoteRepository = getNoteRepository(),
): Promise<StickyNote> {
  const draft = parseNoteDraft(input);
  const timestamp = now.toISOString();
  const note: StickyNote = {
    id: randomUUID(),
    body: draft.body,
    tags: [...draft.tags],
    createdAt: timestamp,
    updatedAt: timestamp,
  };
  return repository.insert(note);
}

export async function updateNote(
  id: string,
  input: unknown,
  now: Date = new Date(),
  repository: NoteRepository = getNoteRepository(),
): Promise<StickyNote> {
  const draft = parseNoteDraft(input);
  const timestamp = now.toISOString();
  const updated = await repository.update(id, (note) => ({
    ...note,
    body: draft.body,
    tags: [...draft.tags],
    updatedAt: timestamp,
  }));
  if (!updated) {
    throw new NotFoundError("Note not found.");
  }
  return updated;
}

export async function deleteNote(
  id: string,
  repository: NoteRepository = getNoteRepository(),
): Promise<void> {
  const removed = await repository.remove(id);
  if (!removed) {
    throw new NotFoundError("Note not found.");
  }
}
