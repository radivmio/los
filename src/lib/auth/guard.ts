import { SESSION_COOKIE_NAME, getAuthState } from "./config";
import { readCookieValue, verifySessionToken } from "./session";

export interface AuthDenied {
  ok: false;
  response: Response;
}

export type AuthResult = { ok: true } | AuthDenied;

function unauthorized(): AuthDenied {
  return {
    ok: false,
    response: Response.json(
      {
        error: {
          code: "UNAUTHORIZED",
          message: "Authentication required.",
        },
      },
      { status: 401, headers: { "Cache-Control": "no-store" } },
    ),
  };
}

function notConfigured(reason: string): AuthDenied {
  return {
    ok: false,
    response: Response.json(
      {
        error: {
          code: "AUTH_NOT_CONFIGURED",
          message: "Authentication is not configured on the server.",
          detail: reason,
        },
      },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    ),
  };
}

/** Checks the session cookie on a server request using the current env config. */
export function checkRequestAuth(
  request: Request | undefined,
  nowMs: number = Date.now(),
): AuthResult {
  const state = getAuthState();
  if (state.status === "open-dev") {
    return { ok: true };
  }
  if (state.status === "unconfigured") {
    return notConfigured(state.reason);
  }
  const cookieHeader = request?.headers.get("cookie") ?? null;
  const token = readCookieValue(cookieHeader, SESSION_COOKIE_NAME);
  if (!verifySessionToken(token, nowMs, state.config.sessionSecret)) {
    return unauthorized();
  }
  return { ok: true };
}

/**
 * Wraps a route handler so every API request is authenticated server-side,
 * independent of the proxy matcher.
 */
export function withApiAuth<C = unknown>(
  handler: (request: Request, context: C) => Promise<Response> | Response,
): (request?: Request, context?: C) => Promise<Response> {
  return async (request?: Request, context?: C): Promise<Response> => {
    const auth = checkRequestAuth(request);
    if (!auth.ok) {
      return auth.response;
    }
    return handler(request ?? new Request("http://localhost/"), context as C);
  };
}
