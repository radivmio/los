import { describe, expect, it, vi } from "vitest";
import { waitForServer } from "./readiness";

function response(status: number): Response {
  return new Response("body", { status });
}

describe("waitForServer", () => {
  it("resolves on the first healthy response", async () => {
    const fetchImpl = vi.fn(async () => response(200)) as unknown as typeof fetch;

    await waitForServer("http://127.0.0.1:1/", {
      fetchImpl,
      timeoutMs: 1000,
      intervalMs: 10,
      now: () => 0,
      sleep: async () => undefined,
    });

    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("retries connection failures until the server answers", async () => {
    let calls = 0;
    let clock = 0;
    const fetchImpl = (async () => {
      calls += 1;
      if (calls < 3) {
        throw new Error("ECONNREFUSED");
      }
      return response(200);
    }) as unknown as typeof fetch;

    await waitForServer("http://127.0.0.1:1/", {
      fetchImpl,
      timeoutMs: 1000,
      intervalMs: 10,
      now: () => clock,
      sleep: async () => {
        clock += 10;
      },
    });

    expect(calls).toBe(3);
  });

  it("keeps retrying while the server reports 5xx", async () => {
    let calls = 0;
    let clock = 0;
    const fetchImpl = (async () => {
      calls += 1;
      return response(calls < 2 ? 503 : 200);
    }) as unknown as typeof fetch;

    await waitForServer("http://127.0.0.1:1/", {
      fetchImpl,
      timeoutMs: 1000,
      intervalMs: 10,
      now: () => clock,
      sleep: async () => {
        clock += 10;
      },
    });

    expect(calls).toBe(2);
  });

  it("treats a 4xx as ready because the server is routing", async () => {
    const fetchImpl = vi.fn(async () => response(404)) as unknown as typeof fetch;

    await expect(
      waitForServer("http://127.0.0.1:1/", {
        fetchImpl,
        timeoutMs: 1000,
        intervalMs: 10,
        now: () => 0,
        sleep: async () => undefined,
      }),
    ).resolves.toBeUndefined();
  });

  it("gives up once the timeout elapses", async () => {
    let clock = 0;
    const fetchImpl = (async () => {
      throw new Error("ECONNREFUSED");
    }) as unknown as typeof fetch;

    await expect(
      waitForServer("http://127.0.0.1:1/", {
        fetchImpl,
        timeoutMs: 20,
        intervalMs: 5,
        now: () => clock,
        sleep: async () => {
          clock += 5;
        },
      }),
    ).rejects.toThrow(/did not become ready/);
  });
});
