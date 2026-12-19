import "server-only";

import { redirect } from "next/navigation";

import { getAdminSessionDenialReason, toAdminActor } from "@/lib/auth/admin-access";
import {
  canAccessPortal,
  canSignInAsPortalUser,
  isPortalMfaSatisfied,
  toPortalActor,
  type PortalActor,
} from "@/lib/auth/portal-access";
import {
  readPortalSessionClaims,
} from "@/lib/auth/portal-session";
import { adminRoutes, authRoutes, platformRoutes, safePortalCallbackUrl } from "@/lib/auth/routes";
import { readAdminSessionClaims } from "@/lib/auth/session";
import { prisma } from "@/lib/db/prisma";

const userSelect = {
  id: true,
  email: true,
  firstName: true,
  lastName: true,
  role: true,
  status: true,
  accountType: true,
  mfaEnabled: true,
  sessionVersion: true,
  passwordChangeRequired: true,
} as const;

/**
 * Portal actor: ACTIVE USER via portal_session, or ACTIVE admin via admin_session.
 * USER never becomes an admin actor through this helper.
 */
type PortalSession = { actor: PortalActor; passwordChangeRequired: boolean; via: "portal" | "admin" };

/** Valid portal (or admin) session, whatever the state of the password. */
async function readPortalSession(): Promise<PortalSession | null> {
  const portalClaims = await readPortalSessionClaims();
  if (portalClaims) {
    const user = await prisma.user.findUnique({
      where: { id: portalClaims.sub },
      select: userSelect,
    });

    if (user && user.sessionVersion === (portalClaims.sv ?? 0) && canSignInAsPortalUser(user) && canAccessPortal(user) && isPortalMfaSatisfied(user, portalClaims.mfaAt)) {
      return {
        actor: { ...toPortalActor(user), mfaEnabled: user.mfaEnabled },
        passwordChangeRequired: user.passwordChangeRequired,
        via: "portal",
      };
    }
  }

  const adminClaims = await readAdminSessionClaims();
  if (!adminClaims) {
    return null;
  }

  const user = await prisma.user.findUnique({
    where: { id: adminClaims.sub },
    select: userSelect,
  });

  if (!user || user.sessionVersion !== (adminClaims.sv ?? 0) || getAdminSessionDenialReason(user, adminClaims.mfaAt)) {
    return null;
  }

  const admin = toAdminActor(user);
  if (!admin) {
    return null;
  }

  return {
    actor: { ...toPortalActor(admin), mfaEnabled: admin.mfaEnabled },
    passwordChangeRequired: user.passwordChangeRequired,
    via: "admin",
  };
}

/** Null while the password chosen by an administrator has not been replaced (T105). */
export async function getOptionalPortalActor(): Promise<PortalActor | null> {
  const session = await readPortalSession();
  return session && !session.passwordChangeRequired ? session.actor : null;
}

/** Only for the portal password change page and its action (portal session). */
export async function getPortalActorAwaitingPasswordChange(): Promise<PortalActor | null> {
  const session = await readPortalSession();
  return session?.passwordChangeRequired && session.via === "portal" ? session.actor : null;
}

export async function requirePortalActor(): Promise<PortalActor> {
  const session = await readPortalSession();
  if (session && !session.passwordChangeRequired) {
    return session.actor;
  }
  if (session) {
    // An administrator changes the password in the console.
    redirect(session.via === "portal" ? platformRoutes.passwordChange : adminRoutes.passwordChange);
  }

  redirect(authRoutes.sessionExpired);
}

export async function redirectIfPortalAuthenticated(callbackUrl?: string) {
  const actor = await getOptionalPortalActor();
  if (actor) {
    redirect(safePortalCallbackUrl(callbackUrl));
  }
}
