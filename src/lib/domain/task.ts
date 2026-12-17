import { ValidationError } from "./errors";

export const TASK_TITLE_MAX_LENGTH = 160;
export const TASK_TAG_MAX_LENGTH = 24;
export const TASK_MAX_TAGS = 8;
export const TASK_TIME_MINUTES_MIN = 1;
export const TASK_TIME_MINUTES_MAX = 1440;

export const ENERGY_LEVELS = ["low", "medium", "high"] as const;
export type EnergyLevel = (typeof ENERGY_LEVELS)[number];

export const ENERGY_LABELS: Record<EnergyLevel, string> = {
  low: "Low",
  medium: "Medium",
  high: "High",
};

export const TASK_STATUSES = ["open", "done"] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];

export const TASK_STATUS_LABELS: Record<TaskStatus, string> = {
  open: "Open",
  done: "Done",
};

export interface Task {
  id: string;
  title: string;
  tags: string[];
  timeMinutes: number;
  energy: EnergyLevel;
  /** Calendar date in YYYY-MM-DD form. */
  dueDate: string;
  status: TaskStatus;
  /** ISO timestamp when the task was marked done, otherwise null. */
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface TaskDraft {
  title: string;
  tags: string[];
  timeMinutes: number;
  energy: EnergyLevel;
  dueDate: string;
  status: TaskStatus;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function isEnergyLevel(value: unknown): value is EnergyLevel {
  return typeof value === "string" && (ENERGY_LEVELS as readonly string[]).includes(value);
}

export function isTaskStatus(value: unknown): value is TaskStatus {
  return typeof value === "string" && (TASK_STATUSES as readonly string[]).includes(value);
}

/** Checks for a real calendar date in YYYY-MM-DD form. */
export function isValidDueDate(value: unknown): value is string {
  if (typeof value !== "string") {
    return false;
  }
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) {
    return false;
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 1900 || year > 2999) {
    return false;
  }
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

function parseTitle(value: unknown, errors: Record<string, string>): string {
  if (typeof value !== "string" || value.trim().length === 0) {
    errors.title = "Title is required.";
    return "";
  }
  const trimmed = value.trim();
  if (trimmed.length > TASK_TITLE_MAX_LENGTH) {
    errors.title = `Title must be ${TASK_TITLE_MAX_LENGTH} characters or fewer.`;
    return "";
  }
  return trimmed;
}

function parseTags(value: unknown, errors: Record<string, string>): string[] {
  if (value === undefined || value === null) {
    errors.tags = "Add at least one tag.";
    return [];
  }
  let raw: unknown[];
  if (typeof value === "string") {
    raw = value.split(",");
  } else if (Array.isArray(value)) {
    raw = value;
  } else {
    errors.tags = "Tags must be text or a list of text.";
    return [];
  }

  const tags: string[] = [];
  const seen = new Set<string>();
  let invalid = false;
  for (const entry of raw) {
    if (typeof entry !== "string") {
      errors.tags = "Each tag must be text.";
      return [];
    }
    const normalized = entry
      .trim()
      .replace(/^#+/, "")
      .trim()
      .replace(/\s+/g, " ")
      .toLowerCase();
    if (normalized.length === 0) {
      continue;
    }
    if (normalized.length > TASK_TAG_MAX_LENGTH) {
      errors.tags = `Each tag must be ${TASK_TAG_MAX_LENGTH} characters or fewer.`;
      invalid = true;
      continue;
    }
    if (seen.has(normalized)) {
      continue;
    }
    seen.add(normalized);
    tags.push(normalized);
  }

  if (invalid) {
    return [];
  }
  if (tags.length === 0) {
    errors.tags = "Add at least one tag.";
    return [];
  }
  if (tags.length > TASK_MAX_TAGS) {
    errors.tags = `Use at most ${TASK_MAX_TAGS} tags.`;
    return [];
  }
  return tags;
}

function parseTimeMinutes(value: unknown, errors: Record<string, string>): number {
  if (value === undefined || value === null || value === "") {
    errors.timeMinutes = "Time needed is required.";
    return 0;
  }
  if (
    typeof value !== "number" ||
    !Number.isInteger(value) ||
    value < TASK_TIME_MINUTES_MIN ||
    value > TASK_TIME_MINUTES_MAX
  ) {
    errors.timeMinutes = `Time needed must be a whole number of minutes from ${TASK_TIME_MINUTES_MIN} to ${TASK_TIME_MINUTES_MAX}.`;
    return 0;
  }
  return value;
}

function parseEnergy(value: unknown, errors: Record<string, string>): EnergyLevel {
  if (value === undefined || value === null || value === "") {
    errors.energy = "Energy needed is required.";
    return "medium";
  }
  if (!isEnergyLevel(value)) {
    errors.energy = "Energy needed must be low, medium, or high.";
    return "medium";
  }
  return value;
}

function parseDueDate(value: unknown, errors: Record<string, string>): string {
  if (value === undefined || value === null || value === "") {
    errors.dueDate = "Due date is required.";
    return "";
  }
  if (typeof value !== "string") {
    errors.dueDate = "Due date must be a real date in YYYY-MM-DD format.";
    return "";
  }
  const trimmed = value.trim();
  if (trimmed.length === 0) {
    errors.dueDate = "Due date is required.";
    return "";
  }
  if (!isValidDueDate(trimmed)) {
    errors.dueDate = "Due date must be a real date in YYYY-MM-DD format.";
    return "";
  }
  return trimmed;
}

function parseStatus(value: unknown, errors: Record<string, string>): TaskStatus {
  if (value === undefined || value === null || value === "") {
    return "open";
  }
  if (!isTaskStatus(value)) {
    errors.status = "Status must be open or done.";
    return "open";
  }
  return value;
}

export function parseTaskDraft(input: unknown): TaskDraft {
  const source = isRecord(input) ? input : {};
  const errors: Record<string, string> = {};

  const title = parseTitle(source.title, errors);
  const tags = parseTags(source.tags, errors);
  const timeMinutes = parseTimeMinutes(source.timeMinutes, errors);
  const energy = parseEnergy(source.energy, errors);
  const dueDate = parseDueDate(source.dueDate, errors);
  const status = parseStatus(source.status, errors);

  if (Object.keys(errors).length > 0) {
    throw new ValidationError(errors);
  }
  return { title, tags, timeMinutes, energy, dueDate, status };
}

/** Inbox order: soonest due date first, then oldest created first. */
export function compareTasksByDueDate(a: Task, b: Task): number {
  const due = a.dueDate.localeCompare(b.dueDate);
  if (due !== 0) {
    return due;
  }
  const created = a.createdAt.localeCompare(b.createdAt);
  if (created !== 0) {
    return created;
  }
  return a.title.localeCompare(b.title, undefined, { sensitivity: "base" });
}
