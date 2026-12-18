import { describe, expect, it } from "vitest";
import { findFreePort } from "./ports";

describe("findFreePort", () => {
  it("returns a usable ephemeral port", async () => {
    const port = await findFreePort();
    expect(Number.isInteger(port)).toBe(true);
    expect(port).toBeGreaterThan(0);
    expect(port).toBeLessThan(65_536);
  });

  it("hands out distinct ports to simultaneous callers", async () => {
    const ports = await Promise.all([findFreePort(), findFreePort(), findFreePort()]);
    expect(new Set(ports).size).toBe(ports.length);
  });
});
