import "server-only";

import { cookies } from "next/headers";

import { authCookieName, readSessionCookie } from "@/lib/auth/cookie-names";
import {
  PORTAL_SESSION_COOKIE,
  getPortalSessionCookieOptions,
} from "@/lib/auth/portal-session-cookie";
import {
  createPortalSessionToken,
  verifyPortalSessionToken,
  type PortalSessionClaims,
} from "@/lib/auth/portal-session-token";
import { prisma } from "@/lib/db/prisma";

export async function readPortalSessionClaims(): Promise<PortalSessionClaims | null> {
  const cookieStore = await cookies();
  const cookie = readSessionCookie(cookieStore, PORTAL_SESSION_COOKIE);
  const claims = cookie ? await verifyPortalSessionToken(cookie.token) : null;
  // A legacy-named cookie is only valid for a pre-T086 token.
  return claims && cookie?.legacy && claims.sv !== undefined && authCookieName(PORTAL_SESSION_COOKIE) !== PORTAL_SESSION_COOKIE
    ? null
    : claims;
}

export async function setPortalSessionCookie(
  claims: PortalSessionClaims,
): Promise<void> {
  const { sessionVersion } = await prisma.user.findUniqueOrThrow({
    where: { id: claims.sub },
    select: { sessionVersion: true },
  });
  const token = await createPortalSessionToken({ ...claims, sv: sessionVersion });
  const cookieStore = await cookies();
  cookieStore.set(authCookieName(PORTAL_SESSION_COOKIE), token, getPortalSessionCookieOptions());
}

export async function clearPortalSessionCookie(): Promise<void> {
  const cookieStore = await cookies();
  if (authCookieName(PORTAL_SESSION_COOKIE) !== PORTAL_SESSION_COOKIE) {
    cookieStore.delete(PORTAL_SESSION_COOKIE);
  }
  cookieStore.set(authCookieName(PORTAL_SESSION_COOKIE), "", {
    ...getPortalSessionCookieOptions(),
    maxAge: 0,
  });
}
