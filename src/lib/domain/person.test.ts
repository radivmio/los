import { describe, expect, it } from "vitest";
import { ValidationError } from "./errors";
import {
  BEST_SKILL_MAX_LENGTH,
  NAME_MAX_LENGTH,
  NOTES_MAX_LENGTH,
  ROLE_MAX_LENGTH,
  createEvaluation,
  parseEvaluationDraft,
  parsePersonDraft,
} from "./person";
import { METRIC_IDS } from "./rubric";

function validScores() {
  return Object.fromEntries(METRIC_IDS.map((id) => [id, 4]));
}

function expectFieldError(run: () => unknown, field: string, pattern?: RegExp) {
  try {
    run();
    throw new Error("Expected a ValidationError to be thrown");
  } catch (error) {
    expect(error).toBeInstanceOf(ValidationError);
    const validationError = error as ValidationError;
    expect(validationError.fields[field]).toBeDefined();
    if (pattern) {
      expect(validationError.fields[field]).toMatch(pattern);
    }
  }
}

describe("parsePersonDraft", () => {
  it("trims name and role", () => {
    expect(parsePersonDraft({ name: "  Ada Lovelace ", role: "  Tech lead  " })).toEqual({
      name: "Ada Lovelace",
      role: "Tech lead",
    });
  });

  it("requires both name and role", () => {
    expectFieldError(() => parsePersonDraft({ name: "", role: "Designer" }), "name", /required/i);
    expectFieldError(() => parsePersonDraft({ name: "Ada", role: "   " }), "role", /required/i);
  });

  it("collects both errors at once", () => {
    try {
      parsePersonDraft({});
      throw new Error("Expected failure");
    } catch (error) {
      const validationError = error as ValidationError;
      expect(validationError.fields).toEqual({
        name: "Name is required.",
        role: "Role is required.",
      });
    }
  });

  it("rejects non-object input", () => {
    expectFieldError(() => parsePersonDraft(null), "name");
    expectFieldError(() => parsePersonDraft("Ada"), "role");
  });

  it("enforces maximum lengths", () => {
    expectFieldError(
      () => parsePersonDraft({ name: "a".repeat(NAME_MAX_LENGTH + 1), role: "Dev" }),
      "name",
      new RegExp(String(NAME_MAX_LENGTH)),
    );
    expectFieldError(
      () => parsePersonDraft({ name: "Ada", role: "r".repeat(ROLE_MAX_LENGTH + 1) }),
      "role",
      new RegExp(String(ROLE_MAX_LENGTH)),
    );
    expect(
      parsePersonDraft({ name: "a".repeat(NAME_MAX_LENGTH), role: "r".repeat(ROLE_MAX_LENGTH) }),
    ).toBeTruthy();
  });
});

describe("parseEvaluationDraft", () => {
  it("accepts a complete, valid evaluation", () => {
    const draft = parseEvaluationDraft({
      scores: validScores(),
      bestSkill: "  Visual design ",
      notes: "  Reliable in crunch. ",
    });
    expect(draft.scores).toEqual(validScores());
    expect(draft.bestSkill).toBe("Visual design");
    expect(draft.notes).toBe("Reliable in crunch.");
  });

  it("defaults optional text fields to empty strings", () => {
    const draft = parseEvaluationDraft({ scores: validScores() });
    expect(draft.bestSkill).toBe("");
    expect(draft.notes).toBe("");
  });

  it("reports every missing or invalid metric", () => {
    try {
      parseEvaluationDraft({ scores: { followThrough: 3 } });
      throw new Error("Expected failure");
    } catch (error) {
      const validationError = error as ValidationError;
      expect(validationError.fields["scores.followThrough"]).toBeUndefined();
      for (const id of METRIC_IDS.filter((metricId) => metricId !== "followThrough")) {
        expect(validationError.fields[`scores.${id}`]).toMatch(/1 to 5/);
      }
    }
  });

  it("rejects non-integer, out-of-range, and non-number scores", () => {
    expectFieldError(
      () => parseEvaluationDraft({ scores: { ...validScores(), outputCare: 3.5 } }),
      "scores.outputCare",
    );
    expectFieldError(
      () => parseEvaluationDraft({ scores: { ...validScores(), outputCare: 0 } }),
      "scores.outputCare",
    );
    expectFieldError(
      () => parseEvaluationDraft({ scores: { ...validScores(), outputCare: 6 } }),
      "scores.outputCare",
    );
    expectFieldError(
      () => parseEvaluationDraft({ scores: { ...validScores(), outputCare: "5" } }),
      "scores.outputCare",
    );
  });

  it("rejects unknown metrics", () => {
    expectFieldError(
      () => parseEvaluationDraft({ scores: { ...validScores(), vibes: 5 } }),
      "scores.vibes",
      /Unknown metric/,
    );
  });

  it("enforces text limits", () => {
    expectFieldError(
      () =>
        parseEvaluationDraft({
          scores: validScores(),
          bestSkill: "s".repeat(BEST_SKILL_MAX_LENGTH + 1),
        }),
      "bestSkill",
    );
    expectFieldError(
      () =>
        parseEvaluationDraft({
          scores: validScores(),
          notes: "n".repeat(NOTES_MAX_LENGTH + 1),
        }),
      "notes",
    );
    expectFieldError(
      () => parseEvaluationDraft({ scores: validScores(), notes: 42 }),
      "notes",
      /must be text/,
    );
  });
});

describe("createEvaluation", () => {
  it("stamps updatedAt and copies scores defensively", () => {
    const draft = parseEvaluationDraft({ scores: validScores(), bestSkill: "Writing" });
    const now = new Date("2026-01-15T10:00:00.000Z");
    const evaluation = createEvaluation(draft, now);
    expect(evaluation.updatedAt).toBe("2026-01-15T10:00:00.000Z");
    expect(evaluation.bestSkill).toBe("Writing");
    expect(evaluation.scores).toEqual(draft.scores);
    expect(evaluation.scores).not.toBe(draft.scores);
  });
});
