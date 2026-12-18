export const TAG_MAX_LENGTH = 24;
export const MAX_TAGS = 8;

/**
 * Normalizes comma-separated or array tags shared by tasks and sticky notes:
 * lowercase, trimmed, no leading #, single spaces, de-duplicated, 1..8 tags.
 */
export function parseTagList(
  value: unknown,
  errors: Record<string, string>,
  field = "tags",
): string[] {
  if (value === undefined || value === null) {
    errors[field] = "Add at least one tag.";
    return [];
  }
  let raw: unknown[];
  if (typeof value === "string") {
    raw = value.split(",");
  } else if (Array.isArray(value)) {
    raw = value;
  } else {
    errors[field] = "Tags must be text or a list of text.";
    return [];
  }

  const tags: string[] = [];
  const seen = new Set<string>();
  let invalid = false;
  for (const entry of raw) {
    if (typeof entry !== "string") {
      errors[field] = "Each tag must be text.";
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
    if (normalized.length > TAG_MAX_LENGTH) {
      errors[field] = `Each tag must be ${TAG_MAX_LENGTH} characters or fewer.`;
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
    errors[field] = "Add at least one tag.";
    return [];
  }
  if (tags.length > MAX_TAGS) {
    errors[field] = `Use at most ${MAX_TAGS} tags.`;
    return [];
  }
  return tags;
}
