import type { NoteDraft, StickyNote } from "../domain/note";
import { request } from "./api-client";

export { ApiError } from "./api-client";

function noteUrl(id: string): string {
  return `/api/notes/${encodeURIComponent(id)}`;
}

export async function createNoteRequest(input: NoteDraft): Promise<StickyNote> {
  const body = await request<{ note: StickyNote }>("/api/notes", {
    method: "POST",
    body: JSON.stringify(input),
  });
  return body.note;
}

export async function updateNoteRequest(id: string, input: NoteDraft): Promise<StickyNote> {
  const body = await request<{ note: StickyNote }>(noteUrl(id), {
    method: "PATCH",
    body: JSON.stringify(input),
  });
  return body.note;
}

export async function deleteNoteRequest(id: string): Promise<void> {
  await request<void>(noteUrl(id), { method: "DELETE" });
}
