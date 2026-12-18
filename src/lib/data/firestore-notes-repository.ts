import {
  collection,
  doc,
  getDoc,
  getDocs,
  runTransaction,
  setDoc,
  type Firestore,
} from "../firebase/firestore";
import { NOTE_BODY_MAX_LENGTH, NOTE_MAX_TAGS, type StickyNote } from "../domain/note";
import { StoreError } from "./store-error";
import type { NoteRepository } from "./notes-repository";

export const NOTES_COLLECTION = "notes";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function documentPath(id: string): string {
  return `${NOTES_COLLECTION}/${id}`;
}

/**
 * Converts a Firestore document into a StickyNote. The document id is the
 * authoritative note id. Throws StoreError on malformed documents so broken
 * data fails loudly instead of rendering blank notes.
 */
export function parseNoteDocument(id: string, data: unknown): StickyNote {
  if (typeof id !== "string" || id.trim().length === 0 || !isRecord(data)) {
    throw new StoreError("Unexpected note document: expected an object with an id.");
  }
  const { body, tags, createdAt, updatedAt } = data;
  if (
    typeof body !== "string" ||
    body.trim().length === 0 ||
    body.length > NOTE_BODY_MAX_LENGTH ||
    !Array.isArray(tags) ||
    tags.length === 0 ||
    tags.length > NOTE_MAX_TAGS ||
    !tags.every((tag) => typeof tag === "string" && tag.trim().length > 0) ||
    typeof createdAt !== "string" ||
    typeof updatedAt !== "string"
  ) {
    throw new StoreError(
      `Unexpected document shape for ${documentPath(id)}: body, tags, createdAt, and updatedAt are invalid.`,
    );
  }

  return {
    id,
    body,
    tags: [...(tags as string[])],
    createdAt,
    updatedAt,
  };
}

function noteFields(note: StickyNote) {
  return {
    body: note.body,
    tags: [...note.tags],
    createdAt: note.createdAt,
    updatedAt: note.updatedAt,
  };
}

export function createFirestoreNoteRepository(db: Firestore): NoteRepository {
  const notes = () => collection(db, NOTES_COLLECTION);
  const noteRef = (id: string) => doc(db, NOTES_COLLECTION, id);

  return {
    async list() {
      const snapshot = await getDocs(notes());
      return snapshot.docs.map((entry) => parseNoteDocument(entry.id, entry.data()));
    },

    async get(id) {
      const snapshot = await getDoc(noteRef(id));
      return snapshot.exists() ? parseNoteDocument(snapshot.id, snapshot.data()) : null;
    },

    async insert(note) {
      await setDoc(noteRef(note.id), noteFields(note));
      return { ...note, tags: [...note.tags] };
    },

    async update(id, update) {
      try {
        return await runTransaction(db, async (transaction) => {
          const reference = noteRef(id);
          const snapshot = await transaction.get(reference);
          if (!snapshot.exists()) {
            return null;
          }
          const current = parseNoteDocument(snapshot.id, snapshot.data());
          const next = update(current);
          transaction.set(reference, noteFields(next));
          return { ...next, tags: [...next.tags] };
        });
      } catch (error) {
        if (error instanceof StoreError) {
          throw error;
        }
        throw new StoreError(
          `Could not update ${documentPath(id)}: ${(error as Error).message}`,
        );
      }
    },

    async remove(id) {
      try {
        return await runTransaction(db, async (transaction) => {
          const reference = noteRef(id);
          const snapshot = await transaction.get(reference);
          if (!snapshot.exists()) {
            return false;
          }
          transaction.delete(reference);
          return true;
        });
      } catch (error) {
        if (error instanceof StoreError) {
          throw error;
        }
        throw new StoreError(
          `Could not remove ${documentPath(id)}: ${(error as Error).message}`,
        );
      }
    },
  };
}
