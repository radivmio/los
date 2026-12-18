export const SESSION_COOKIE_NAME = "lifeos_session";
export const DEFAULT_SESSION_TTL_SECONDS = 60 * 60 * 24 * 30;
export const MIN_SESSION_SECRET_LENGTH = 32;

export interface AuthConfig {
  password: string;
  sessionSecret: string;
  sessionTtlSeconds: number;
}

export type AuthState =
  | { status: "configured"; config: AuthConfig }
  | { status: "open-dev" }
  | { status: "unconfigured"; reason: string };

function nonEmpty(value: string | undefined): string | null {
  return value !== undefined && value.trim().length > 0 ? value.trim() : null;
}

function parseTtlSeconds(value: string | null): number {
  if (value === null) {
    return DEFAULT_SESSION_TTL_SECONDS;
  }
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    return DEFAULT_SESSION_TTL_SECONDS;
  }
  return parsed;
}

/**
 * Resolves the single-user access gate from environment variables. Production
 * fails closed whenever the password or session secret is missing; local
 * development stays open only when neither credential is configured.
 */
export function readAuthState(
  env: Record<string, string | undefined> = process.env,
): AuthState {
  const password = nonEmpty(env.LIFEOS_PASSWORD);
  const sessionSecret = nonEmpty(env.LIFEOS_SESSION_SECRET);
  const sessionTtlSeconds = parseTtlSeconds(nonEmpty(env.LIFEOS_SESSION_TTL_SECONDS));

  if (password !== null && sessionSecret !== null) {
    if (sessionSecret.length < MIN_SESSION_SECRET_LENGTH) {
      return {
        status: "unconfigured",
        reason: `LIFEOS_SESSION_SECRET must be at least ${MIN_SESSION_SECRET_LENGTH} characters.`,
      };
    }
    return {
      status: "configured",
      config: { password, sessionSecret, sessionTtlSeconds },
    };
  }

  if (password === null && sessionSecret === null && env.NODE_ENV !== "production") {
    return { status: "open-dev" };
  }

  return {
    status: "unconfigured",
    reason: "Set LIFEOS_PASSWORD and LIFEOS_SESSION_SECRET.",
  };
}

export function getAuthState(): AuthState {
  return readAuthState(process.env);
}
