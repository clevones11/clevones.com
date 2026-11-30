"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import type { MfaCodeState } from "@/components/auth/mfa-code-form";
import type { EnrollmentState } from "@/components/auth/mfa-enrollment-steps";
import { auditActions, writeAuditLog } from "@/lib/admin/audit";
import { disableMfaEnrollment } from "@/lib/auth/mfa-enrollment";
import {
  beginEnrollment,
  confirmEnrollment,
  replaceRecoveryCodes,
  verifyFactor,
} from "@/lib/auth/mfa-operations";
import { verifyPassword } from "@/lib/auth/password";
import { clearPortalSessionCookie, setPortalSessionCookie } from "@/lib/auth/portal-session";
import { clearFailedMfaSetup, isMfaSetupRateLimited, registerFailedMfaSetup } from "@/lib/auth/rate-limit";
import { getRequestAuditContext } from "@/lib/auth/request-context";
import { requirePortalActor } from "@/lib/auth/require-portal";
import { authRoutes, platformRoutes } from "@/lib/auth/routes";
import { nowSeconds } from "@/lib/auth/step-up";
import { revokeAllSessions } from "@/lib/auth/revoke-sessions";
import { notifySecurityEvent } from "@/lib/auth/security-notify";
import { prisma } from "@/lib/db/prisma";
import { adminMfaConfirmSchema } from "@/lib/validation/admin-auth";

const GENERIC_ERROR = "La vérification a échoué. Contrôlez votre saisie.";
const RATE_LIMIT_ERROR = "Trop de tentatives. Réessayez dans quelques minutes.";
const FORBIDDEN_ERROR = "Réservé aux comptes du portail.";

/** Password re-check, rate limited; admins manage their MFA in the console. */
async function reauthenticatePortalUser(formData: FormData) {
  const actor = await requirePortalActor();
  const ctx = await getRequestAuditContext();
  if (actor.role !== "USER") {
    return { error: FORBIDDEN_ERROR } as const;
  }
  if (isMfaSetupRateLimited(actor.id, ctx.ipAddress)) {
    return { error: RATE_LIMIT_ERROR } as const;
  }
  const user = await prisma.user.findUnique({
    where: { id: actor.id },
    select: { id: true, email: true, role: true, passwordHash: true },
  });
  const password = String(formData.get("password") ?? "").slice(0, 128);
  if (!user || !(await verifyPassword(user.passwordHash, password))) {
    registerFailedMfaSetup(actor.id, ctx.ipAddress);
    return { error: GENERIC_ERROR } as const;
  }
  clearFailedMfaSetup(actor.id, ctx.ipAddress);
  // Never hand the password hash to the callers.
  return { user: { id: user.id, email: user.email, role: user.role }, ctx } as const;
}

export async function startPortalEnrollment(
  _state: EnrollmentState,
  formData: FormData,
): Promise<EnrollmentState> {
  const checked = await reauthenticatePortalUser(formData);
  if ("error" in checked) {
    return { error: checked.error };
  }
  try {
    return await beginEnrollment(checked.user, checked.ctx);
  } catch {
    return { error: "La MFA est déjà active ou temporairement indisponible." };
  }
}

export async function confirmPortalEnrollment(
  _state: EnrollmentState,
  formData: FormData,
): Promise<EnrollmentState> {
  const actor = await requirePortalActor();
  const parsed = adminMfaConfirmSchema.safeParse({ code: formData.get("code") });
  if (actor.role !== "USER" || !parsed.success) {
    return { error: GENERIC_ERROR };
  }
  const result = await confirmEnrollment(actor.id, parsed.data.code, await getRequestAuditContext());
  if (!result.ok) {
    return { error: result.reason === "expired" ? "La configuration a expiré. Recommencez." : GENERIC_ERROR };
  }
  await notifySecurityEvent(actor.email, "MFA_ENABLED");
  await setPortalSessionCookie({ sub: actor.id, email: actor.email, role: "USER", mfaAt: nowSeconds() });
  return { recoveryCodes: result.recoveryCodes, continueHref: platformRoutes.portal };
}

export async function regeneratePortalRecoveryCodes(
  _state: MfaCodeState,
  formData: FormData,
): Promise<MfaCodeState> {
  const actor = await requirePortalActor();
  if (actor.role !== "USER") {
    return { error: FORBIDDEN_ERROR };
  }
  const ctx = await getRequestAuditContext();
  let recoveryCodes: string[] = [];
  const result = await verifyFactor(
    actor.id,
    String(formData.get("code") ?? ""),
    ctx,
    auditActions.MFA_STEP_UP_FAILED,
    async (tx, _method, secretId) => {
      recoveryCodes = await replaceRecoveryCodes(tx, actor.id, secretId, ctx);
    },
  );
  return result.ok
    ? { recoveryCodes }
    : { error: result.reason === "rate_limited" ? RATE_LIMIT_ERROR : GENERIC_ERROR };
}

export async function disablePortalMfa(
  _state: MfaCodeState,
  formData: FormData,
): Promise<MfaCodeState> {
  const checked = await reauthenticatePortalUser(formData);
  if ("error" in checked) {
    return { error: checked.error };
  }
  const { user, ctx } = checked;
  const result = await verifyFactor(
    user.id,
    String(formData.get("code") ?? ""),
    ctx,
    auditActions.MFA_STEP_UP_FAILED,
    async (tx, method, secretId) => {
      await disableMfaEnrollment(tx, { userId: user.id, secretId });
      await revokeAllSessions(tx, user.id);
      await writeAuditLog(
        {
          actorId: user.id,
          action: auditActions.MFA_DISABLED,
          entityType: "User",
          entityId: user.id,
          metadata: { role: user.role, method },
          ...ctx,
        },
        tx,
      );
    },
  );
  if (!result.ok) {
    return { error: result.reason === "rate_limited" ? RATE_LIMIT_ERROR : GENERIC_ERROR };
  }
  // Every session was revoked: this one is reopened without a second factor.
  await setPortalSessionCookie({ sub: user.id, email: user.email, role: "USER" });
  await notifySecurityEvent(user.email, "MFA_DISABLED");
  revalidatePath(platformRoutes.security);
  return {};
}

export async function signOutPortalEverywhere(): Promise<void> {
  const actor = await requirePortalActor();
  if (actor.role === "USER") {
    const ctx = await getRequestAuditContext();
    await prisma.$transaction(async (tx) => {
      await revokeAllSessions(tx, actor.id);
      await writeAuditLog(
        {
          actorId: actor.id,
          action: auditActions.SESSIONS_REVOKED,
          entityType: "User",
          entityId: actor.id,
          metadata: { surface: "portal" },
          ...ctx,
        },
        tx,
      );
    });
    await notifySecurityEvent(actor.email, "SESSIONS_REVOKED");
  }
  await clearPortalSessionCookie();
  redirect(authRoutes.signIn);
}
