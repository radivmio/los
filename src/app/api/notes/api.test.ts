import { beforeEach, describe, expect, it, vi } from "vitest";
import type { NoteRepository } from "@/lib/data/notes-repository";
import { createInMemoryNoteRepository } from "@/test/support/in-memory-note-repository";
import { GET as listNotesRoute, POST as createNoteRoute } from "./route";
import {
  DELETE as deleteNoteRoute,
  GET as getNoteRoute,
  PATCH as updateNoteRoute,
} from "./[id]/route";

const mocks = vi.hoisted(() => ({
  repository: null as NoteRepository | null,
}));

vi.mock("@/lib/data/notes-store", () => ({
  getNoteRepository: () => {
    if (mocks.repository === null) {
      throw new Error("Test repository was not initialised.");
    }
    return mocks.repository;
  },
}));

beforeEach(() => {
  mocks.repository = createInMemoryNoteRepository();
});

function jsonRequest(method: string, body?: unknown): Request {
  return new Request("http://localhost/api/notes", {
    method,
    headers: { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

function rawRequest(method: string, body: string): Request {
  return new Request("http://localhost/api/notes", {
    method,
    headers: { "content-type": "application/json" },
    body,
  });
}

function context(id: string) {
  return { params: Promise.resolve({ id }) };
}

function validNote() {
  return {
    body: "Ask the landlord about the boiler receipt",
    tags: ["home", "admin"],
  };
}

describe("notes API", () => {
  it("lists an empty board", async () => {
    const response = await listNotesRoute();
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ notes: [] });
  });

  it("creates a note and returns it in the list", async () => {
    const created = await createNoteRoute(
      jsonRequest("POST", { ...validNote(), body: "  Ask about the boiler " }),
    );
    expect(created.status).toBe(201);
    const { note } = await created.json();
    expect(note).toMatchObject({
      body: "Ask about the boiler",
      tags: ["home", "admin"],
    });

    const list = await listNotesRoute();
    await expect(list.json()).resolves.toEqual({ notes: [note] });
  });

  it("rejects invalid notes with field errors", async () => {
    const response = await createNoteRoute(
      jsonRequest("POST", { body: " ", tags: " " }),
    );
    expect(response.status).toBe(400);
    const body = await response.json();
    expect(body.error.code).toBe("VALIDATION_ERROR");
    expect(body.error.fields).toMatchObject({
      body: "Note text is required.",
      tags: "Add at least one tag.",
    });
  });

  it("rejects malformed JSON bodies", async () => {
    const response = await createNoteRoute(rawRequest("POST", "{ nope"));
    expect(response.status).toBe(400);
    expect((await response.json()).error.code).toBe("INVALID_JSON");
  });

  it("returns 404 with a stable code for unknown ids", async () => {
    const response = await getNoteRoute(jsonRequest("GET"), context("missing"));
    expect(response.status).toBe(404);
    expect((await response.json()).error.code).toBe("NOT_FOUND");
  });

  it("returns a note by id", async () => {
    const created = await createNoteRoute(jsonRequest("POST", validNote()));
    const { note } = await created.json();
    const response = await getNoteRoute(jsonRequest("GET"), context(note.id));
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ note });
  });

  it("updates a note", async () => {
    const created = await createNoteRoute(jsonRequest("POST", validNote()));
    const { note } = await created.json();
    const response = await updateNoteRoute(
      jsonRequest("PATCH", {
        body: "Updated note text",
        tags: ["errand"],
      }),
      context(note.id),
    );
    expect(response.status).toBe(200);
    const { note: updated } = await response.json();
    expect(updated).toMatchObject({
      id: note.id,
      body: "Updated note text",
      tags: ["errand"],
    });
  });

  it("validates updates and reports unknown ids", async () => {
    const created = await createNoteRoute(jsonRequest("POST", validNote()));
    const { note } = await created.json();

    const invalid = await updateNoteRoute(
      jsonRequest("PATCH", { body: "", tags: ["home"] }),
      context(note.id),
    );
    expect(invalid.status).toBe(400);
    expect((await invalid.json()).error.fields.body).toMatch(/required/i);

    const missing = await updateNoteRoute(jsonRequest("PATCH", validNote()), context("missing"));
    expect(missing.status).toBe(404);

    const malformed = await updateNoteRoute(rawRequest("PATCH", "nope"), context(note.id));
    expect(malformed.status).toBe(400);
  });

  it("deletes a note", async () => {
    const created = await createNoteRoute(jsonRequest("POST", validNote()));
    const { note } = await created.json();

    const removed = await deleteNoteRoute(jsonRequest("DELETE"), context(note.id));
    expect(removed.status).toBe(204);

    const after = await getNoteRoute(jsonRequest("GET"), context(note.id));
    expect(after.status).toBe(404);
  });

  it("returns a 500 envelope when storage fails unexpectedly", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.spyOn(mocks.repository!, "list").mockRejectedValueOnce(new Error("Firestore down"));

    const response = await listNotesRoute();
    expect(response.status).toBe(500);
    expect((await response.json()).error.code).toBe("INTERNAL_ERROR");
    expect(errorSpy).toHaveBeenCalled();
  });
});
