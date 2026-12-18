import { ValidationError } from "./errors";

export const SITE_TITLE_MAX_LENGTH = 80;
export const SITE_URL_MAX_LENGTH = 500;
export const SITE_DESCRIPTION_MAX_LENGTH = 200;

export interface Site {
  id: string;
  title: string;
  url: string;
  description: string;
  /** Total shortcut opens recorded for this site. */
  visits: number;
  /** ISO timestamp of the most recent recorded open, or null. */
  lastVisitedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SiteDraft {
  title: string;
  url: string;
  description: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseTitle(value: unknown, errors: Record<string, string>): string {
  if (typeof value !== "string" || value.trim().length === 0) {
    errors.title = "Title is required.";
    return "";
  }
  const trimmed = value.trim();
  if (trimmed.length > SITE_TITLE_MAX_LENGTH) {
    errors.title = `Title must be ${SITE_TITLE_MAX_LENGTH} characters or fewer.`;
    return "";
  }
  return trimmed;
}

/** Normalizes a URL to an absolute http(s) address. */
export function normalizeSiteUrl(value: unknown): string | null {
  if (typeof value !== "string") {
    return null;
  }
  const trimmed = value.trim();
  if (trimmed.length === 0 || /\s/.test(trimmed)) {
    return null;
  }
  const withScheme = /^[a-z][a-z0-9+.-]*:/i.test(trimmed)
    ? trimmed
    : `https://${trimmed}`;
  let parsed: URL;
  try {
    parsed = new URL(withScheme);
  } catch {
    return null;
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    return null;
  }
  if (parsed.hostname.length === 0) {
    return null;
  }
  const normalized = parsed.toString();
  if (normalized.length > SITE_URL_MAX_LENGTH) {
    return null;
  }
  return normalized;
}

function parseUrl(value: unknown, errors: Record<string, string>): string {
  if (typeof value !== "string" || value.trim().length === 0) {
    errors.url = "URL is required.";
    return "";
  }
  const normalized = normalizeSiteUrl(value);
  if (!normalized) {
    errors.url = "Enter a valid http or https URL.";
    return "";
  }
  return normalized;
}

function parseDescription(value: unknown, errors: Record<string, string>): string {
  if (value === undefined || value === null) {
    return "";
  }
  if (typeof value !== "string") {
    errors.description = "Description must be text.";
    return "";
  }
  const trimmed = value.trim();
  if (trimmed.length > SITE_DESCRIPTION_MAX_LENGTH) {
    errors.description = `Description must be ${SITE_DESCRIPTION_MAX_LENGTH} characters or fewer.`;
    return "";
  }
  return trimmed;
}

export function parseSiteDraft(input: unknown): SiteDraft {
  const source = isRecord(input) ? input : {};
  const errors: Record<string, string> = {};

  const title = parseTitle(source.title, errors);
  const url = parseUrl(source.url, errors);
  const description = parseDescription(source.description, errors);

  if (Object.keys(errors).length > 0) {
    throw new ValidationError(errors);
  }
  return { title, url, description };
}

/** Display host without a leading "www.". */
export function siteHostname(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./i, "");
  } catch {
    return url;
  }
}

export function compareSitesByTitle(a: Site, b: Site): number {
  return a.title.localeCompare(b.title, undefined, { sensitivity: "base" });
}

function lastVisitedTime(site: Site): number {
  if (!site.lastVisitedAt) {
    return 0;
  }
  const time = Date.parse(site.lastVisitedAt);
  return Number.isNaN(time) ? 0 : time;
}

/** Most-opened shortcuts first, then most recently opened, then title. */
export function compareSitesByVisits(a: Site, b: Site): number {
  if (a.visits !== b.visits) {
    return b.visits - a.visits;
  }
  const recency = lastVisitedTime(b) - lastVisitedTime(a);
  if (recency !== 0) {
    return recency;
  }
  return compareSitesByTitle(a, b);
}
