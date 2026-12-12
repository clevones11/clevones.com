import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

import {
  adminRoutes,
  authRoutes,
  isAdminProtectedPath,
  isAdminPublicPath,
  isProtectedPath,
  safeAdminCallbackUrl,
} from "@/lib/auth";
import { ADMIN_MFA_ENROLL_COOKIE, authCookieName, readAuthCookie, readSessionCookie } from "@/lib/auth/cookie-names";
import { ADMIN_MFA_CHALLENGE_COOKIE } from "@/lib/auth/mfa-challenge-cookie";
import { ADMIN_ENROLL_TOKEN, verifyMfaChallengeToken } from "@/lib/auth/mfa-challenge-token";
import { PORTAL_SESSION_COOKIE } from "@/lib/auth/portal-session-cookie";
import { verifyPortalSessionToken } from "@/lib/auth/portal-session-token";
import {
  ADMIN_SESSION_COOKIE,
  ADMIN_SESSION_RENEW_SECONDS,
  getAdminSessionCookieOptions,
} from "@/lib/auth/session-cookie";
import { createAdminSessionToken, verifyAdminSessionToken } from "@/lib/auth/session-token";
import { getLocaleFromPath } from "@/lib/i18n/routes";
import { localeHeaderName } from "@/lib/i18n/request";
import { WORKSPACE_LOCALE_COOKIE, resolveWorkspaceLocale } from "@/lib/workspace/content";
import { getWorkspaceOrigin, isWorkspacePath, routeByHost } from "@/lib/workspace/host";
import { isWorkspaceProtectedPath, workspaceRoutes } from "@/lib/workspace/routes";
import {
  STAFF_SESSION_COOKIE,
  STAFF_SESSION_RENEW_SECONDS,
  createStaffSessionToken,
  getStaffSessionCookieOptions,
  verifyStaffSessionToken,
} from "@/lib/workspace/session-token";
import {
  NONCE_HEADER,
  buildContentSecurityPolicy,
  buildResponseSecurityHeaders,
  cspHeaderName,
  generateNonce,
  isCspReportOnly,
  isProductionEnv,
} from "@/lib/security/headers";

function isE2eLoopbackOrigin(parsed: URL): boolean {
  if (!["1", "true", "yes", "on"].includes(String(process.env.X200_E2E || "").toLowerCase())) {
    return false;
  }
  const host = parsed.hostname.replace(/^\[|\]$/g, "").toLowerCase();
  return host === "localhost" || host === "127.0.0.1" || host === "::1";
}

/**
 * Trusted absolute origin for middleware redirects.
 * Never derived from Host or X-Forwarded-* — those remain client-controlled
 * even when Nginx forwards them.
 */
function getTrustedAppOrigin(request: NextRequest): string {
  const raw = process.env.APP_ORIGIN?.trim();
  const isProduction = process.env.NODE_ENV === "production";

  if (raw) {
    let parsed: URL;
    try {
      parsed = new URL(raw);
    } catch {
      throw new Error("APP_ORIGIN must be a valid absolute URL.");
    }

    if (
      isProduction &&
      parsed.protocol !== "https:" &&
      !isE2eLoopbackOrigin(parsed)
    ) {
      throw new Error("APP_ORIGIN must use https: in production.");
    }

    return parsed.origin;
  }

  if (isProduction) {
    throw new Error("APP_ORIGIN must be set in production.");
  }

  return request.nextUrl.origin;
}

/**
 * Locale negotiation, admin session gate, portal session gate and the
 * per-request security headers (CSP nonce, official Next.js pattern).
 * Portal accepts portal_session (USER) or admin_session (ADMIN/SUPER_ADMIN).
 * Admin console accepts only admin_session (MFA path unchanged).
 */
export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const nonce = generateNonce();
  const isProduction = isProductionEnv();
  const reportOnly = isCspReportOnly();
  const csp = buildContentSecurityPolicy({ nonce, isProduction });

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set(
    localeHeaderName,
    isWorkspacePath(pathname)
      ? resolveWorkspaceLocale(request.cookies.get(WORKSPACE_LOCALE_COOKIE)?.value)
      : getLocaleFromPath(pathname),
  );
  requestHeaders.set("x-pathname", pathname);
  // Next.js reads the nonce from the request CSP header and stamps it on its
  // own inline scripts; server components read it from `x-nonce`.
  requestHeaders.set(NONCE_HEADER, nonce);
  requestHeaders.set(cspHeaderName(reportOnly), csp);

  const secure = <T extends NextResponse>(response: T): T => {
    const headers = buildResponseSecurityHeaders({
      nonce,
      pathname,
      isProduction,
      reportOnly,
    });
    for (const [key, value] of Object.entries(headers)) {
      response.headers.set(key, value);
    }
    return response;
  };

  const next = () =>
    secure(
      NextResponse.next({
        request: {
          headers: requestHeaders,
        },
      }),
    );

  // Liveness probe: no auth, no APP_ORIGIN redirect dependency.
  if (pathname === "/health") {
    return next();
  }

  // Host first: a page of the wrong side is never rendered, whatever the cookies.
  const hostDecision = routeByHost({
    host: request.headers.get("host"),
    pathname,
    search: request.nextUrl.search,
    method: request.method,
  });
  if (hostDecision.action === "redirect") {
    return secure(NextResponse.redirect(hostDecision.location));
  }
  if (hostDecision.action === "not-found") {
    return secure(new NextResponse("Not found", { status: 404 }));
  }
  if (isWorkspacePath(pathname)) {
    return secure(await gateWorkspace(request, next));
  }

  const adminSession = await getAdminSessionFromRequest(request);
  const portalSession = await getPortalSessionFromRequest(request);
  const mfaChallenge = await getMfaChallengeFromRequest(request);
  const origin = getTrustedAppOrigin(request);
  const hasPortalAccess = Boolean(adminSession || portalSession);

  if (isProtectedPath(pathname) && !hasPortalAccess) {
    const loginUrl = new URL(authRoutes.signIn, origin);
    loginUrl.searchParams.set("callbackUrl", pathname);
    return secure(NextResponse.redirect(loginUrl));
  }

  if (isAdminProtectedPath(pathname) && !adminSession) {
    if (mfaChallenge) {
      return secure(NextResponse.redirect(new URL(adminRoutes.mfaVerify, origin)));
    }

    const enrollToken = readAuthCookie(request.cookies, ADMIN_MFA_ENROLL_COOKIE);
    if (enrollToken && (await verifyMfaChallengeToken(enrollToken, ADMIN_ENROLL_TOKEN))) {
      return secure(NextResponse.redirect(new URL(adminRoutes.mfaSetup, origin)));
    }

    const loginUrl = new URL(adminRoutes.login, origin);
    loginUrl.searchParams.set("callbackUrl", pathname);
    return secure(NextResponse.redirect(loginUrl));
  }

  // The setup page shows the recovery codes once, right after the session
  // cookie is set: it must not bounce to the dashboard.
  if (isAdminPublicPath(pathname) && pathname !== adminRoutes.mfaSetup && pathname !== adminRoutes.sessionExpired && adminSession) {
    const callbackUrl = safeAdminCallbackUrl(
      request.nextUrl.searchParams.get("callbackUrl"),
    );
    return secure(NextResponse.redirect(new URL(callbackUrl, origin)));
  }

  const response = next();
  // Sliding inactivity window: page navigations only, so background polling
  // of /api never keeps an unattended console open.
  const now = Math.floor(Date.now() / 1000);
  if (
    adminSession?.sv !== undefined &&
    request.method === "GET" &&
    isAdminProtectedPath(pathname) &&
    now - (adminSession.lastSeenAt ?? 0) >= ADMIN_SESSION_RENEW_SECONDS
  ) {
    response.cookies.set(
      authCookieName(ADMIN_SESSION_COOKIE),
      await createAdminSessionToken({ ...adminSession, lastSeenAt: now }),
      getAdminSessionCookieOptions(),
    );
  }
  return response;
}

/** Signature gate only: role and revocation are checked against the database. */
async function gateWorkspace(request: NextRequest, next: () => NextResponse): Promise<NextResponse> {
  const { pathname } = request.nextUrl;
  if (!isWorkspaceProtectedPath(pathname)) {
    return next();
  }
  const token = readAuthCookie(request.cookies, STAFF_SESSION_COOKIE);
  const session = token ? await verifyStaffSessionToken(token) : null;
  if (!session) {
    const loginUrl = new URL(workspaceRoutes.login, getWorkspaceOrigin() ?? getTrustedAppOrigin(request));
    loginUrl.searchParams.set("callbackUrl", pathname);
    return NextResponse.redirect(loginUrl);
  }
  const response = next();
  const now = Math.floor(Date.now() / 1000);
  if (request.method === "GET" && now - session.lastSeenAt >= STAFF_SESSION_RENEW_SECONDS) {
    response.cookies.set(
      authCookieName(STAFF_SESSION_COOKIE),
      await createStaffSessionToken({ ...session, lastSeenAt: now }),
      getStaffSessionCookieOptions(),
    );
  }
  return response;
}

async function getAdminSessionFromRequest(request: NextRequest) {
  const cookie = readSessionCookie(request.cookies, ADMIN_SESSION_COOKIE);
  const claims = cookie ? await verifyAdminSessionToken(cookie.token) : null;
  return claims && cookie?.legacy && claims.sv !== undefined && authCookieName(ADMIN_SESSION_COOKIE) !== ADMIN_SESSION_COOKIE
    ? null
    : claims;
}

async function getPortalSessionFromRequest(request: NextRequest) {
  const cookie = readSessionCookie(request.cookies, PORTAL_SESSION_COOKIE);
  const claims = cookie ? await verifyPortalSessionToken(cookie.token) : null;
  return claims && cookie?.legacy && claims.sv !== undefined && authCookieName(PORTAL_SESSION_COOKIE) !== PORTAL_SESSION_COOKIE
    ? null
    : claims;
}

async function getMfaChallengeFromRequest(request: NextRequest) {
  const token = readAuthCookie(request.cookies, ADMIN_MFA_CHALLENGE_COOKIE);
  if (!token) {
    return null;
  }

  return verifyMfaChallengeToken(token);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\..*).*)"],
  runtime: "nodejs",
};
