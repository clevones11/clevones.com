import "server-only";

import { cookies, headers } from "next/headers";
import { forbidden, redirect } from "next/navigation";

import { authCookieName, readAuthCookie } from "@/lib/auth/cookie-names";
import { nowSeconds } from "@/lib/auth/step-up";
import { prisma } from "@/lib/db/prisma";
import { can, getStaffSessionDenialReason, type Permission, type StaffActor, type StaffRole } from "@/lib/workspace/roles";
import { workspaceRoutes } from "@/lib/workspace/routes";
import { isWorkspaceOrigin } from "@/lib/workspace/same-origin";
import {
  STAFF_SESSION_COOKIE,
  createStaffSessionToken,
  getStaffSessionCookieOptions,
  verifyStaffSessionToken,
} from "@/lib/workspace/session-token";

/** Call only after a verified second factor. Keeps the original login time. */
export async function setStaffSessionCookie(userId: string): Promise<void> {
  const store = await cookies();
  const previous = readAuthCookie(store, STAFF_SESSION_COOKIE);
  const claims = previous ? await verifyStaffSessionToken(previous) : null;
  const { sessionVersion } = await prisma.user.findUniqueOrThrow({
    where: { id: userId },
    select: { sessionVersion: true },
  });
  const now = nowSeconds();
  const token = await createStaffSessionToken({
    sub: userId,
    mfaAt: now,
    sv: sessionVersion,
    authAt: claims?.sub === userId ? claims.authAt : now,
    lastSeenAt: now,
  });
  store.set(authCookieName(STAFF_SESSION_COOKIE), token, getStaffSessionCookieOptions());
}

export async function clearStaffSessionCookie(): Promise<void> {
  (await cookies()).set(authCookieName(STAFF_SESSION_COOKIE), "", { ...getStaffSessionCookieOptions(), maxAge: 0 });
}

/** The account is re-read on every request: role, status and revocation apply at once. */
export async function getOptionalStaffActor(): Promise<StaffActor | null> {
  const token = readAuthCookie(await cookies(), STAFF_SESSION_COOKIE);
  const claims = token ? await verifyStaffSessionToken(token) : null;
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
      accountType: true,
      staffRole: true,
      status: true,
      mfaEnabled: true,
      sessionVersion: true,
    },
  });
  if (!user || user.sessionVersion !== claims.sv || getStaffSessionDenialReason(user, claims.mfaAt)) {
    return null;
  }
  return {
    id: user.id,
    email: user.email,
    firstName: user.firstName,
    lastName: user.lastName,
    staffRole: user.staffRole as StaffRole,
    mfaVerifiedAt: claims.mfaAt,
  };
}

/** Pages. A missing permission answers 403. */
export async function requireStaff(permission?: Permission): Promise<StaffActor> {
  const actor = await getOptionalStaffActor();
  if (!actor) {
    redirect(workspaceRoutes.sessionExpired);
  }
  if (permission && !can(actor, permission)) {
    forbidden();
  }
  return actor;
}

/** Every workspace server action starts here or with `requireStaffMutation`. */
export async function assertWorkspaceMutation(): Promise<void> {
  if (!isWorkspaceOrigin((await headers()).get("origin"))) {
    forbidden();
  }
}

export async function requireStaffMutation(permission?: Permission): Promise<StaffActor> {
  await assertWorkspaceMutation();
  return requireStaff(permission);
}
