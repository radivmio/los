import { describe, expect, it } from "vitest";
import { avatarTone, formatDate, formatScore, getInitials } from "./format";

describe("getInitials", () => {
  it("uses the first and last word for multi-word names", () => {
    expect(getInitials("Maya Okafor")).toBe("MO");
    expect(getInitials("Ana Maria de la Cruz")).toBe("AC");
  });

  it("uses two letters for single-word names", () => {
    expect(getInitials("Prince")).toBe("PR");
    expect(getInitials("x")).toBe("X");
  });

  it("handles blank names and extra whitespace", () => {
    expect(getInitials("   ")).toBe("?");
    expect(getInitials("  luca   reyes  ")).toBe("LR");
  });
});

describe("formatScore", () => {
  it("always shows one decimal", () => {
    expect(formatScore(4)).toBe("4.0");
    expect(formatScore(4.5)).toBe("4.5");
    expect(formatScore(3.66)).toBe("3.7");
  });
});

describe("formatDate", () => {
  it("formats ISO timestamps in UTC regardless of local timezone", () => {
    expect(formatDate("2026-01-13T23:30:00.000Z")).toBe("13 Jan 2026");
  });

  it("returns unparsable input unchanged", () => {
    expect(formatDate("not-a-date")).toBe("not-a-date");
  });
});

describe("avatarTone", () => {
  it("is deterministic and stays within the palette", () => {
    const first = avatarTone("Maya Okafor");
    expect(avatarTone("Maya Okafor")).toBe(first);
    expect(first).toBeGreaterThanOrEqual(0);
    expect(first).toBeLessThan(6);
  });
});
