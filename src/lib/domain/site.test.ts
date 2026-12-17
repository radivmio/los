import { describe, expect, it } from "vitest";
import { ValidationError } from "./errors";
import {
  SITE_DESCRIPTION_MAX_LENGTH,
  SITE_TITLE_MAX_LENGTH,
  compareSitesByTitle,
  normalizeSiteUrl,
  parseSiteDraft,
  siteHostname,
  type Site,
} from "./site";

function validInput(overrides: Record<string, unknown> = {}) {
  return {
    title: "YouTube",
    url: "youtube.com",
    description: "Channels I follow",
    ...overrides,
  };
}

function expectFieldError(fn: () => unknown, field: string, pattern: RegExp) {
  try {
    fn();
    throw new Error("Expected a ValidationError");
  } catch (error) {
    expect(error).toBeInstanceOf(ValidationError);
    const fields = (error as ValidationError).fields;
    expect(fields[field]).toMatch(pattern);
  }
}

describe("site domain", () => {
  it("normalizes drafts and prefixes missing https", () => {
    expect(parseSiteDraft(validInput())).toEqual({
      title: "YouTube",
      url: "https://youtube.com/",
      description: "Channels I follow",
    });
    expect(parseSiteDraft(validInput({ title: "  GitHub ", url: " https://github.com/x " }))).toEqual(
      {
        title: "GitHub",
        url: "https://github.com/x",
        description: "Channels I follow",
      },
    );
  });

  it("defaults an omitted description to an empty string", () => {
    expect(parseSiteDraft({ title: "Example", url: "http://example.com" })).toEqual({
      title: "Example",
      url: "http://example.com/",
      description: "",
    });
  });

  it("accepts only http and https urls", () => {
    expect(normalizeSiteUrl("ftp://example.com")).toBeNull();
    expect(normalizeSiteUrl("javascript:alert(1)")).toBeNull();
    expect(normalizeSiteUrl("not a url")).toBeNull();
    expect(normalizeSiteUrl("")).toBeNull();
    expect(normalizeSiteUrl(42)).toBeNull();
    expect(normalizeSiteUrl("https://example.com")).toBe("https://example.com/");
  });

  it("reports field errors for invalid drafts", () => {
    expectFieldError(() => parseSiteDraft(validInput({ title: "" })), "title", /required/i);
    expectFieldError(
      () => parseSiteDraft(validInput({ title: "x".repeat(SITE_TITLE_MAX_LENGTH + 1) })),
      "title",
      /characters or fewer/i,
    );
    expectFieldError(() => parseSiteDraft(validInput({ url: "" })), "url", /required/i);
    expectFieldError(() => parseSiteDraft(validInput({ url: "ftp://x" })), "url", /valid http/i);
    expectFieldError(
      () => parseSiteDraft(validInput({ description: 42 })),
      "description",
      /text/i,
    );
    expectFieldError(
      () =>
        parseSiteDraft(
          validInput({ description: "x".repeat(SITE_DESCRIPTION_MAX_LENGTH + 1) }),
        ),
      "description",
      /characters or fewer/i,
    );
    expectFieldError(() => parseSiteDraft(null), "title", /required/i);
  });

  it("derives a display hostname without www", () => {
    expect(siteHostname("https://www.youtube.com/feed")).toBe("youtube.com");
    expect(siteHostname("not a url")).toBe("not a url");
  });

  it("sorts sites alphabetically by title, ignoring case", () => {
    const site = (title: string): Site => ({
      id: title,
      title,
      url: `https://${title.toLowerCase()}.com/`,
      description: "",
      createdAt: "2026-12-17T09:00:00.000Z",
      updatedAt: "2026-12-17T09:00:00.000Z",
    });
    const sorted = [site("youtube"), site("GitHub"), site("reddit")]
      .sort(compareSitesByTitle)
      .map((entry) => entry.title);
    expect(sorted).toEqual(["GitHub", "reddit", "youtube"]);
  });
});
