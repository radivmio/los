import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE_NAME, getAuthState } from "@/lib/auth/config";
import { verifySessionToken } from "@/lib/auth/session";

const PUBLIC_API_PATHS = new Set(["/api/auth/login", "/api/auth/logout"]);

function isApiPath(pathname: string): boolean {
  return pathname === "/api" || pathname.startsWith("/api/");
}

function authError(status: number, code: string, message: string): NextResponse {
  return NextResponse.json(
    { error: { code, message } },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}

function withBareShellHeader(request: NextRequest): Headers {
  const headers = new Headers(request.headers);
  headers.set("x-lifeos-bare-shell", "1");
  return headers;
}

/**
 * Single gate in front of every page and API route. Page requests without a
 * valid session redirect to /login; API requests get a JSON 401. Route handlers
 * also call withApiAuth as a second check inside the app runtime.
 */
export function proxy(request: NextRequest): NextResponse {
  const { pathname, search } = request.nextUrl;
  const state = getAuthState();
  const api = isApiPath(pathname);
  const loginPage = pathname === "/login";
  const publicApi = PUBLIC_API_PATHS.has(pathname);

  if (state.status === "open-dev") {
    if (loginPage) {
      return NextResponse.redirect(new URL("/", request.url));
    }
    return NextResponse.next();
  }

  if (state.status === "unconfigured") {
    if (loginPage) {
      return NextResponse.next({
        request: { headers: withBareShellHeader(request) },
      });
    }
    if (api) {
      if (publicApi) {
        return NextResponse.next();
      }
      return authError(
        503,
        "AUTH_NOT_CONFIGURED",
        "Authentication is not configured on the server.",
      );
    }
    return NextResponse.redirect(new URL("/login", request.url));
  }

  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  const authenticated = verifySessionToken(
    token,
    Date.now(),
    state.config.sessionSecret,
  );

  if (loginPage) {
    if (authenticated) {
      return NextResponse.redirect(new URL("/", request.url));
    }
    return NextResponse.next({
      request: { headers: withBareShellHeader(request) },
    });
  }

  if (api) {
    if (publicApi) {
      return NextResponse.next();
    }
    if (!authenticated) {
      return authError(401, "UNAUTHORIZED", "Authentication required.");
    }
    return NextResponse.next();
  }

  if (!authenticated) {
    const loginUrl = new URL("/login", request.url);
    if (pathname !== "/") {
      loginUrl.searchParams.set("next", `${pathname}${search}`);
    }
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|robots.txt|sitemap.xml).*)"],
};
