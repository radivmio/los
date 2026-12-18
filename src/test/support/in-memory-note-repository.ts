import type { NoteRepository } from "@/lib/data/notes-repository";
import type { StickyNote } from "@/lib/domain/note";

function cloneNote(note: StickyNote): StickyNote {
  return { ...note, tags: [...note.tags] };
}

/** In-memory NoteRepository used by service and API route tests. */
export function createInMemoryNoteRepository(seed: StickyNote[] = []): NoteRepository {
  const notes = new Map<string, StickyNote>(seed.map((note) => [note.id, cloneNote(note)]));

  return {
    async list() {
      return Array.from(notes.values(), cloneNote);
    },
    async get(id) {
      const note = notes.get(id);
      return note ? cloneNote(note) : null;
    },
    async insert(note) {
      notes.set(note.id, cloneNote(note));
      return cloneNote(note);
    },
    async update(id, update) {
      const current = notes.get(id);
      if (!current) {
        return null;
      }
      const next = update(cloneNote(current));
      notes.set(id, cloneNote(next));
      return cloneNote(next);
    },
    async remove(id) {
      return notes.delete(id);
    },
  };
}
