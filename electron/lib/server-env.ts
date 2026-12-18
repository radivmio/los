/** Loopback host the bundled Next server binds to. */
export const SERVER_HOST = "127.0.0.1";

/** Loose string map callers can pass in; matches `child_process.spawn` input. */
export type ServerEnvInput = Record<string, string | undefined>;

/**
 * Builds the environment for the bundled Next server process.
 *
 * `ELECTRON_RUN_AS_NODE` lets the app spawn its own Electron binary as a plain
 * Node process, so a packaged build does not depend on a system-wide Node
 * install.
 */
export function buildServerEnv(
  base: ServerEnvInput,
  port: number,
  hostname = SERVER_HOST,
): NodeJS.ProcessEnv {
  return {
    ...base,
    NODE_ENV: "production",
    PORT: String(port),
    HOSTNAME: hostname,
    ELECTRON_RUN_AS_NODE: "1",
  };
}
