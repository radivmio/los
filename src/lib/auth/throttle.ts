export interface LoginThrottleOptions {
  maxAttempts: number;
  windowMs: number;
}

export interface LoginThrottle {
  retryAfterSeconds(key: string, nowMs: number): number;
  recordFailure(key: string, nowMs: number): void;
  reset(key: string): void;
}

const MAX_TRACKED_KEYS = 1000;

/**
 * Small in-memory sliding-window throttle for password attempts. Serverless
 * instances each keep their own map, so this raises the cost of guessing while
 * the long password remains the primary gate.
 */
export function createLoginThrottle(
  options: LoginThrottleOptions,
): LoginThrottle {
  const attempts = new Map<string, number[]>();

  function recentAttempts(key: string, nowMs: number): number[] {
    const cutoff = nowMs - options.windowMs;
    const recent = (attempts.get(key) ?? []).filter((time) => time > cutoff);
    if (recent.length === 0) {
      attempts.delete(key);
    } else {
      attempts.set(key, recent);
    }
    return recent;
  }

  return {
    retryAfterSeconds(key, nowMs) {
      const recent = recentAttempts(key, nowMs);
      if (recent.length < options.maxAttempts) {
        return 0;
      }
      const oldest = recent[0];
      const remainingMs = oldest + options.windowMs - nowMs;
      return Math.max(1, Math.ceil(remainingMs / 1000));
    },

    recordFailure(key, nowMs) {
      const recent = recentAttempts(key, nowMs);
      recent.push(nowMs);
      attempts.set(key, recent);
      if (attempts.size > MAX_TRACKED_KEYS) {
        const oldestKey = attempts.keys().next().value;
        if (oldestKey !== undefined) {
          attempts.delete(oldestKey);
        }
      }
    },

    reset(key) {
      attempts.delete(key);
    },
  };
}
