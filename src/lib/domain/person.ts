import { ValidationError } from "./errors";
import {
  METRIC_IDS,
  RUBRIC_METRICS,
  isMetricId,
  isValidScore,
  type MetricScores,
  type Score,
} from "./rubric";

export const NAME_MAX_LENGTH = 80;
export const ROLE_MAX_LENGTH = 80;
export const BEST_SKILL_MAX_LENGTH = 120;
export const NOTES_MAX_LENGTH = 1000;

export interface Evaluation {
  scores: MetricScores;
  bestSkill: string;
  notes: string;
  updatedAt: string;
}

export interface Person {
  id: string;
  name: string;
  role: string;
  createdAt: string;
  updatedAt: string;
  evaluation: Evaluation | null;
}

export interface PersonDraft {
  name: string;
  role: string;
}

export interface EvaluationDraft {
  scores: MetricScores;
  bestSkill: string;
  notes: string;
}

const METRIC_NAMES = new Map(RUBRIC_METRICS.map((metric) => [metric.id, metric.name]));

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readRequiredText(
  value: unknown,
  field: "name" | "role",
  label: string,
  maxLength: number,
  errors: Record<string, string>,
): string {
  if (typeof value !== "string" || value.trim().length === 0) {
    errors[field] = `${label} is required.`;
    return "";
  }
  const trimmed = value.trim();
  if (trimmed.length > maxLength) {
    errors[field] = `${label} must be ${maxLength} characters or fewer.`;
    return "";
  }
  return trimmed;
}

function readOptionalText(
  value: unknown,
  field: string,
  label: string,
  maxLength: number,
  errors: Record<string, string>,
): string {
  if (value === undefined || value === null) {
    return "";
  }
  if (typeof value !== "string") {
    errors[field] = `${label} must be text.`;
    return "";
  }
  const trimmed = value.trim();
  if (trimmed.length > maxLength) {
    errors[field] = `${label} must be ${maxLength} characters or fewer.`;
    return "";
  }
  return trimmed;
}

export function parsePersonDraft(input: unknown): PersonDraft {
  const source = isRecord(input) ? input : {};
  const errors: Record<string, string> = {};

  const name = readRequiredText(source.name, "name", "Name", NAME_MAX_LENGTH, errors);
  const role = readRequiredText(source.role, "role", "Role", ROLE_MAX_LENGTH, errors);

  if (Object.keys(errors).length > 0) {
    throw new ValidationError(errors);
  }
  return { name, role };
}

export function parseEvaluationDraft(input: unknown): EvaluationDraft {
  const source = isRecord(input) ? input : {};
  const errors: Record<string, string> = {};

  const rawScores = isRecord(source.scores) ? source.scores : {};
  for (const key of Object.keys(rawScores)) {
    if (!isMetricId(key)) {
      errors[`scores.${key}`] = `Unknown metric "${key}".`;
    }
  }

  const scores: Partial<MetricScores> = {};
  for (const id of METRIC_IDS) {
    const value = rawScores[id];
    if (!isValidScore(value)) {
      errors[`scores.${id}`] =
        `${METRIC_NAMES.get(id) ?? id} must be a whole number from 1 to 5.`;
      continue;
    }
    scores[id] = value as Score;
  }

  const bestSkill = readOptionalText(
    source.bestSkill,
    "bestSkill",
    "Best skill",
    BEST_SKILL_MAX_LENGTH,
    errors,
  );
  const notes = readOptionalText(
    source.notes,
    "notes",
    "Notes",
    NOTES_MAX_LENGTH,
    errors,
  );

  if (Object.keys(errors).length > 0) {
    throw new ValidationError(errors);
  }

  return { scores: scores as MetricScores, bestSkill, notes };
}

export function createEvaluation(draft: EvaluationDraft, now: Date): Evaluation {
  return {
    scores: { ...draft.scores },
    bestSkill: draft.bestSkill,
    notes: draft.notes,
    updatedAt: now.toISOString(),
  };
}
