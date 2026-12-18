import { describe, expect, it } from "vitest";
import { ValidationError } from "./errors";
import {
  NOTE_BODY_MAX_LENGTH,
  NOTE_MAX_TAGS,
  NOTE_TAG_MAX_LENGTH,
  compareStickyNotes,
  parseNoteDraft,
  type StickyNote,
} from "./note";

function expectFieldError(fn: () => unknown, field: string, pattern: RegExp) {
  try {
    fn();
    throw new Error("Expected a ValidationError");
  } catch (error) {
    expect(error).toBeInstanceOf(ValidationError);
    expect((error as ValidationError).fields[field]).toMatch(pattern);
  }
}

describe("parseNoteDraft", () => {
  it("trims the body and normalizes tags like tasks", () => {
    const draft = parseNoteDraft({
      body: "  Buy stamps on the way home  ",
      tags: " Home, #Admin, home, deep  work ",
    });
    expect(draft).toEqual({
      body: "Buy stamps on the way home",
      tags: ["home", "admin", "deep work"],
    });
  });

  it("accepts an array of tags as well as a comma-separated string", () => {
    const draft = parseNoteDraft({
      body: "Idea for the weekend",
      tags: [" #Errand ", "phone", "#errand"],
    });
    expect(draft.tags).toEqual(["errand", "phone"]);
  });

  it("keeps internal line breaks in the body", () => {
    const draft = parseNoteDraft({ body: "Line one\nLine two", tags: ["idea"] });
    expect(draft.body).toBe("Line one\nLine two");
  });

  it("rejects a missing or blank body", () => {
    expectFieldError(() => parseNoteDraft({ body: "   ", tags: "home" }), "body", /required/i);
    expectFieldError(() => parseNoteDraft({ tags: "home" }), "body", /required/i);
    expectFieldError(() => parseNoteDraft({ body: 42, tags: "home" }), "body", /required/i);
  });

  it("rejects an oversized body", () => {
    expectFieldError(
      () =>
        parseNoteDraft({
          body: "a".repeat(NOTE_BODY_MAX_LENGTH + 1),
          tags: "home",
        }),
      "body",
      /2000 characters/,
    );
  });

  it("applies the same tag hierarchy rules as tasks", () => {
    expectFieldError(
      () => parseNoteDraft({ body: "Note", tags: " , # " }),
      "tags",
      /at least one/i,
    );
    expectFieldError(() => parseNoteDraft({ body: "Note", tags: 42 }), "tags", /text/i);
    expectFieldError(
      () => parseNoteDraft({ body: "Note", tags: ["ok", 7] }),
      "tags",
      /each tag/i,
    );
    expectFieldError(
      () => parseNoteDraft({ body: "Note", tags: "a".repeat(NOTE_TAG_MAX_LENGTH + 1) }),
      "tags",
      new RegExp(`${NOTE_TAG_MAX_LENGTH} characters`),
    );
    const tooMany = Array.from({ length: NOTE_MAX_TAGS + 1 }, (_, index) => `tag${index}`);
    expectFieldError(
      () => parseNoteDraft({ body: "Note", tags: tooMany }),
      "tags",
      /at most 8 tags/,
    );
  });
});

describe("compareStickyNotes", () => {
  function note(overrides: Partial<StickyNote>): StickyNote {
    return {
      id: "n1",
      body: "Note",
      tags: ["home"],
      createdAt: "2026-12-17T09:00:00.000Z",
      updatedAt: "2026-12-17T09:00:00.000Z",
      ...overrides,
    };
  }

  it("orders newest notes first and breaks ties by body", () => {
    const older = note({ id: "a", body: "Older", createdAt: "2026-12-16T09:00:00.000Z" });
    const zebra = note({ id: "z", body: "Zebra", createdAt: "2026-12-17T09:00:00.000Z" });
    const alpha = note({ id: "b", body: "Alpha", createdAt: "2026-12-17T09:00:00.000Z" });

    expect([older, zebra, alpha].sort(compareStickyNotes)).toEqual([alpha, zebra, older]);
  });
});
