import "server-only";

import { cookies } from "next/headers";

import { authCookieName, readSessionCookie } from "@/lib/auth/cookie-names";
import {
  ADMIN_SESSION_COOKIE,
  getAdminSessionCookieOptions,
} from "@/lib/auth/session-cookie";
import {
  createAdminSessionToken,
  verifyAdminSessionToken,
  type AdminSessionClaims,
} from "@/lib/auth/session-token";
import { prisma } from "@/lib/db/prisma";

export async function readAdminSessionClaims(): Promise<AdminSessionClaims | null> {
  const cookieStore = await cookies();
  const cookie = readSessionCookie(cookieStore, ADMIN_SESSION_COOKIE);
  const claims = cookie ? await verifyAdminSessionToken(cookie.token) : null;
  // A legacy-named cookie is only valid for a pre-T086 token.
  return claims && cookie?.legacy && claims.sv !== undefined && authCookieName(ADMIN_SESSION_COOKIE) !== ADMIN_SESSION_COOKIE
    ? null
    : claims;
}

export async function setAdminSessionCookie(
  claims: AdminSessionClaims,
): Promise<void> {
  const { sessionVersion } = await prisma.user.findUniqueOrThrow({
    where: { id: claims.sub },
    select: { sessionVersion: true },
  });
  const token = await createAdminSessionToken({ ...claims, sv: sessionVersion });
  const cookieStore = await cookies();
  cookieStore.set(authCookieName(ADMIN_SESSION_COOKIE), token, getAdminSessionCookieOptions());
}

export async function clearAdminSessionCookie(): Promise<void> {
  const cookieStore = await cookies();
  if (authCookieName(ADMIN_SESSION_COOKIE) !== ADMIN_SESSION_COOKIE) {
    cookieStore.delete(ADMIN_SESSION_COOKIE);
  }
  cookieStore.set(authCookieName(ADMIN_SESSION_COOKIE), "", {
    ...getAdminSessionCookieOptions(),
    maxAge: 0,
  });
}
