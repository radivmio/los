import { ValidationError } from "./errors";
import { MAX_TAGS, TAG_MAX_LENGTH, parseTagList } from "./tags";

export const NOTE_BODY_MAX_LENGTH = 2000;
export const NOTE_MAX_TAGS = MAX_TAGS;
export const NOTE_TAG_MAX_LENGTH = TAG_MAX_LENGTH;

export interface StickyNote {
  id: string;
  body: string;
  /** Same normalized tag hierarchy as tasks: lowercase, 1..8 tags. */
  tags: string[];
  createdAt: string;
  updatedAt: string;
}

export interface NoteDraft {
  body: string;
  tags: string[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseBody(value: unknown, errors: Record<string, string>): string {
  if (typeof value !== "string" || value.trim().length === 0) {
    errors.body = "Note text is required.";
    return "";
  }
  const trimmed = value.trim();
  if (trimmed.length > NOTE_BODY_MAX_LENGTH) {
    errors.body = `Note text must be ${NOTE_BODY_MAX_LENGTH} characters or fewer.`;
    return "";
  }
  return trimmed;
}

export function parseNoteDraft(input: unknown): NoteDraft {
  const source = isRecord(input) ? input : {};
  const errors: Record<string, string> = {};

  const body = parseBody(source.body, errors);
  const tags = parseTagList(source.tags, errors);

  if (Object.keys(errors).length > 0) {
    throw new ValidationError(errors);
  }
  return { body, tags };
}

/** Board order: newest note first, then stable by body. */
export function compareStickyNotes(a: StickyNote, b: StickyNote): number {
  const created = b.createdAt.localeCompare(a.createdAt);
  if (created !== 0) {
    return created;
  }
  const body = a.body.localeCompare(b.body, undefined, { sensitivity: "base" });
  if (body !== 0) {
    return body;
  }
  return a.id.localeCompare(b.id);
}
