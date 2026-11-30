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

export async function getOptionalAdminActor(): Promise<AdminActor | null> {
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
    },
  });

  if (!user || user.sessionVersion !== (claims.sv ?? 0) || getAdminSessionDenialReason(user, claims.mfaAt)) {
    return null;
  }

  const actor = toAdminActor(user);
  return actor ? { ...actor, mfaVerifiedAt: claims.mfaAt } : null;
}

export async function requireAdmin(): Promise<AdminActor> {
  const actor = await getOptionalAdminActor();
  if (actor) {
    return actor;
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
