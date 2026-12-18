import { describe, expect, it } from "vitest";
import { avatarTone, formatDate, formatDateTime, formatDuration, formatScore, getInitials } from "./format";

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

describe("formatDateTime", () => {
  it("formats an ISO timestamp with date, 24h time, and UTC", () => {
    expect(formatDateTime("2026-12-18T23:05:00.000Z")).toBe("18 Dec 2026, 23:05 UTC");
  });

  it("returns unparsable input unchanged", () => {
    expect(formatDateTime("not-a-date")).toBe("not-a-date");
  });
});

describe("formatDuration", () => {
  it("formats minutes, whole hours, and mixed durations", () => {
    expect(formatDuration(0)).toBe("0m");
    expect(formatDuration(45)).toBe("45m");
    expect(formatDuration(60)).toBe("1h");
    expect(formatDuration(90)).toBe("1h 30m");
    expect(formatDuration(1440)).toBe("24h");
  });

  it("clamps invalid or negative input to zero", () => {
    expect(formatDuration(-10)).toBe("0m");
    expect(formatDuration(Number.NaN)).toBe("0m");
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
