import "server-only";

import { redirect } from "next/navigation";

import {
  getAdminSessionDenialReason,
  toAdminActor,
  type AdminActor,
} from "@/lib/auth/admin-access";
import { adminRoutes, safeAdminCallbackUrl } from "@/lib/auth/routes";
import {
  readAdminSessionClaims,
} from "@/lib/auth/session";
import { prisma } from "@/lib/db/prisma";

type AdminSession = { actor: AdminActor; passwordChangeRequired: boolean };

/** Valid admin session, whatever the state of the password. */
async function readAdminSession(): Promise<AdminSession | null> {
  const claims = await readAdminSessionClaims();
  if (!claims) {
    return null;
  }

  const user = await prisma.user.findUnique({
    where: { id: claims.sub },
    select: {
      id: true,
      email: true,
      firstName: true,
      lastName: true,
      role: true,
      status: true,
      mfaEnabled: true,
      sessionVersion: true,
      passwordChangeRequired: true,
    },
  });

  if (!user || user.sessionVersion !== (claims.sv ?? 0) || getAdminSessionDenialReason(user, claims.mfaAt)) {
    return null;
  }

  const actor = toAdminActor(user);
  return actor ? { actor: { ...actor, mfaVerifiedAt: claims.mfaAt }, passwordChangeRequired: user.passwordChangeRequired } : null;
}

/** Null while the password chosen by an administrator has not been replaced (T105). */
export async function getOptionalAdminActor(): Promise<AdminActor | null> {
  const session = await readAdminSession();
  return session && !session.passwordChangeRequired ? session.actor : null;
}

/** Only for the password change page and its action. */
export async function getAdminActorAwaitingPasswordChange(): Promise<AdminActor | null> {
  const session = await readAdminSession();
  return session?.passwordChangeRequired ? session.actor : null;
}

export async function requireAdmin(): Promise<AdminActor> {
  const session = await readAdminSession();
  if (session && !session.passwordChangeRequired) {
    return session.actor;
  }
  if (session) {
    redirect(adminRoutes.passwordChange);
  }

  // Cookies cannot be changed while rendering a page: a route handler does it.
  redirect(adminRoutes.sessionExpired);
}

export async function redirectIfAdminAuthenticated(callbackUrl?: string) {
  const actor = await getOptionalAdminActor();
  if (actor) {
    redirect(safeAdminCallbackUrl(callbackUrl));
  }
}
