export interface WaitForServerOptions {
  /** Total time to keep probing before giving up. */
  timeoutMs?: number;
  /** Delay between probes. */
  intervalMs?: number;
  fetchImpl?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
}

const defaultSleep = (ms: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Polls the server until it answers with anything below 500. Connection
 * failures and 5xx responses are retried; a 4xx means the server is listening
 * and routing, which is all the window needs.
 */
export async function waitForServer(
  url: string,
  options: WaitForServerOptions = {},
): Promise<void> {
  const {
    timeoutMs = 30_000,
    intervalMs = 200,
    fetchImpl = fetch,
    sleep = defaultSleep,
    now = Date.now,
  } = options;

  const deadline = now() + timeoutMs;
  let lastError: unknown = null;

  while (now() < deadline) {
    try {
      const response = await fetchImpl(url, { method: "GET", redirect: "manual" });
      if (response.status < 500) {
        return;
      }
      lastError = new Error(`Server responded with ${response.status}.`);
    } catch (error) {
      lastError = error;
    }
    await sleep(intervalMs);
  }

  throw new Error(`Server at ${url} did not become ready in time.`, {
    cause: lastError,
  });
}
