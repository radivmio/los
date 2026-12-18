import { beforeEach, describe, expect, it, vi } from "vitest";
import { createInMemoryNoteRepository } from "../../test/support/in-memory-note-repository";
import { StoreError, type NoteRepository } from "../data/notes-repository";
import { NotFoundError, ValidationError } from "../domain/errors";
import * as notes from "./notes-service";

let repository: NoteRepository;

beforeEach(() => {
  repository = createInMemoryNoteRepository();
});

function noteInput(overrides: Record<string, unknown> = {}) {
  return {
    body: "Ask the landlord about the boiler receipt",
    tags: ["home", "admin"],
    ...overrides,
  };
}

describe("notes service", () => {
  it("starts with an empty board", async () => {
    await expect(notes.listNotes(repository)).resolves.toEqual([]);
  });

  it("creates a note with normalized fields and timestamps", async () => {
    const now = new Date("2026-12-17T09:00:00.000Z");
    const note = await notes.createNote(
      {
        body: "  Ask the landlord about the boiler receipt ",
        tags: " Home, #Admin , home ",
      },
      now,
      repository,
    );

    expect(note.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(note).toMatchObject({
      body: "Ask the landlord about the boiler receipt",
      tags: ["home", "admin"],
      createdAt: "2026-12-17T09:00:00.000Z",
      updatedAt: "2026-12-17T09:00:00.000Z",
    });

    await expect(repository.list()).resolves.toEqual([note]);
  });

  it("rejects invalid notes without writing anything", async () => {
    const insertSpy = vi.spyOn(repository, "insert");
    await expect(
      notes.createNote({ body: "", tags: [] }, new Date(), repository),
    ).rejects.toBeInstanceOf(ValidationError);
    expect(insertSpy).not.toHaveBeenCalled();
    await expect(repository.list()).resolves.toEqual([]);
  });

  it("lists notes newest first", async () => {
    const base = new Date("2026-12-17T09:00:00.000Z");
    await notes.createNote(noteInput({ body: "Older" }), base, repository);
    await notes.createNote(
      noteInput({ body: "Newest" }),
      new Date("2026-12-17T11:00:00.000Z"),
      repository,
    );
    await notes.createNote(
      noteInput({ body: "Middle" }),
      new Date("2026-12-17T10:00:00.000Z"),
      repository,
    );

    const bodies = (await notes.listNotes(repository)).map((note) => note.body);
    expect(bodies).toEqual(["Newest", "Middle", "Older"]);
  });

  it("finds, gets, updates, and deletes notes", async () => {
    const created = await notes.createNote(
      noteInput(),
      new Date("2026-12-17T09:00:00.000Z"),
      repository,
    );

    await expect(notes.findNote(created.id, repository)).resolves.toEqual(created);
    await expect(notes.findNote("missing", repository)).resolves.toBeNull();
    await expect(notes.getNote(created.id, repository)).resolves.toEqual(created);
    await expect(notes.getNote("missing", repository)).rejects.toBeInstanceOf(NotFoundError);

    const updated = await notes.updateNote(
      created.id,
      {
        body: "Ask the landlord about the boiler receipt and the deposit",
        tags: ["home", "money"],
      },
      new Date("2026-12-18T10:00:00.000Z"),
      repository,
    );
    expect(updated).toMatchObject({
      id: created.id,
      body: "Ask the landlord about the boiler receipt and the deposit",
      tags: ["home", "money"],
      createdAt: created.createdAt,
      updatedAt: "2026-12-18T10:00:00.000Z",
    });

    await expect(
      notes.updateNote("missing", noteInput(), new Date(), repository),
    ).rejects.toBeInstanceOf(NotFoundError);

    await notes.deleteNote(created.id, repository);
    await expect(notes.listNotes(repository)).resolves.toEqual([]);
    await expect(notes.deleteNote(created.id, repository)).rejects.toBeInstanceOf(NotFoundError);
  });

  it("validates updates before touching storage", async () => {
    const created = await notes.createNote(noteInput(), new Date(), repository);
    const updateSpy = vi.spyOn(repository, "update");

    await expect(
      notes.updateNote(created.id, noteInput({ tags: " " }), new Date(), repository),
    ).rejects.toBeInstanceOf(ValidationError);
    expect(updateSpy).not.toHaveBeenCalled();
  });

  it("keeps every write when requests overlap", async () => {
    const creates = Array.from({ length: 10 }, (_, index) =>
      notes.createNote(
        noteInput({ body: `Note ${String(index).padStart(2, "0")}` }),
        new Date(),
        repository,
      ),
    );
    const created = await Promise.all(creates);
    expect(new Set(created.map((note) => note.id)).size).toBe(10);
    await expect(notes.listNotes(repository)).resolves.toHaveLength(10);
  });

  it("propagates repository failures instead of pretending the write succeeded", async () => {
    const failure = new StoreError("Firestore unavailable");
    vi.spyOn(repository, "list").mockRejectedValueOnce(failure);
    await expect(notes.listNotes(repository)).rejects.toBe(failure);

    vi.spyOn(repository, "insert").mockRejectedValueOnce(failure);
    await expect(notes.createNote(noteInput(), new Date(), repository)).rejects.toBe(failure);
  });
});
