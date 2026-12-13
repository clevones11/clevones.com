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
import { authRoutes, safePortalCallbackUrl } from "@/lib/auth/routes";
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
} as const;

/**
 * Portal actor: ACTIVE USER via portal_session, or ACTIVE admin via admin_session.
 * USER never becomes an admin actor through this helper.
 */
export async function getOptionalPortalActor(): Promise<PortalActor | null> {
  const portalClaims = await readPortalSessionClaims();
  if (portalClaims) {
    const user = await prisma.user.findUnique({
      where: { id: portalClaims.sub },
      select: userSelect,
    });

    if (user && user.sessionVersion === (portalClaims.sv ?? 0) && canSignInAsPortalUser(user) && canAccessPortal(user) && isPortalMfaSatisfied(user, portalClaims.mfaAt)) {
      return { ...toPortalActor(user), mfaEnabled: user.mfaEnabled };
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

  return { ...toPortalActor(admin), mfaEnabled: admin.mfaEnabled };
}

export async function requirePortalActor(): Promise<PortalActor> {
  const actor = await getOptionalPortalActor();
  if (actor) {
    return actor;
  }

  redirect(authRoutes.sessionExpired);
}

export async function redirectIfPortalAuthenticated(callbackUrl?: string) {
  const actor = await getOptionalPortalActor();
  if (actor) {
    redirect(safePortalCallbackUrl(callbackUrl));
  }
}
