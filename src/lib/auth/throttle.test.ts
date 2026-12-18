import { describe, expect, it } from "vitest";
import { createLoginThrottle } from "./throttle";

describe("createLoginThrottle", () => {
  it("allows attempts below the limit", () => {
    const throttle = createLoginThrottle({ maxAttempts: 2, windowMs: 1000 });
    throttle.recordFailure("ip", 100);
    expect(throttle.retryAfterSeconds("ip", 200)).toBe(0);
  });

  it("blocks once the limit is reached and reports a retry delay", () => {
    const throttle = createLoginThrottle({ maxAttempts: 2, windowMs: 1000 });
    throttle.recordFailure("ip", 100);
    throttle.recordFailure("ip", 200);
    expect(throttle.retryAfterSeconds("ip", 300)).toBe(1);
    expect(throttle.retryAfterSeconds("ip", 1100)).toBe(0);
  });

  it("forgets failures outside the window", () => {
    const throttle = createLoginThrottle({ maxAttempts: 1, windowMs: 1000 });
    throttle.recordFailure("ip", 100);
    expect(throttle.retryAfterSeconds("ip", 1200)).toBe(0);
    throttle.recordFailure("ip", 1300);
    expect(throttle.retryAfterSeconds("ip", 1400)).toBe(1);
  });

  it("tracks keys independently and supports reset", () => {
    const throttle = createLoginThrottle({ maxAttempts: 1, windowMs: 1000 });
    throttle.recordFailure("a", 100);
    expect(throttle.retryAfterSeconds("a", 200)).toBe(1);
    expect(throttle.retryAfterSeconds("b", 200)).toBe(0);
    throttle.reset("a");
    expect(throttle.retryAfterSeconds("a", 200)).toBe(0);
  });
});
