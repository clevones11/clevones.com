"use server";

import { redirect } from "next/navigation";

import type { MfaCodeState } from "@/components/auth/mfa-code-form";
import { auditActions, writeAuditLog } from "@/lib/admin/audit";
import { disableMfaEnrollment } from "@/lib/auth/mfa-enrollment";
import { replaceRecoveryCodes, verifyFactor } from "@/lib/auth/mfa-operations";
import { verifyPassword } from "@/lib/auth/password";
import { clearFailedMfaSetup, isMfaSetupRateLimited, registerFailedMfaSetup } from "@/lib/auth/rate-limit";
import { getRequestAuditContext } from "@/lib/auth/request-context";
import { requireAdmin } from "@/lib/auth/require-admin";
import { adminRoutes } from "@/lib/auth/routes";
import { clearAdminSessionCookie } from "@/lib/auth/session";
import { revokeAllSessions } from "@/lib/auth/revoke-sessions";
import { notifySecurityEvent } from "@/lib/auth/security-notify";
import { prisma } from "@/lib/db/prisma";
import { adminMfaDisableSchema } from "@/lib/validation/admin-auth";

const GENERIC_ERROR = "La vérification a échoué. Contrôlez votre mot de passe ou votre code.";
const RATE_LIMIT_ERROR = "Trop de tentatives. Réessayez dans quelques minutes.";
const FORBIDDEN_ERROR =
  "Cette opération est réservée au super-administrateur, sur son propre compte.";

/** A code typed in the form itself is the step-up proof. */
export async function regenerateRecoveryCodes(
  _state: MfaCodeState,
  formData: FormData,
): Promise<MfaCodeState> {
  const actor = await requireAdmin();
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
  if (!result.ok) {
    return { error: result.reason === "rate_limited" ? RATE_LIMIT_ERROR : GENERIC_ERROR };
  }
  return { recoveryCodes };
}

/** SUPER_ADMIN only, own account, password + fresh second factor. */
export async function disableMfa(_state: MfaCodeState, formData: FormData): Promise<MfaCodeState> {
  const actor = await requireAdmin();
  if (actor.role !== "SUPER_ADMIN") {
    return { error: FORBIDDEN_ERROR };
  }
  const parsed = adminMfaDisableSchema.safeParse({
    password: formData.get("password"),
    code: formData.get("code"),
  });
  if (!parsed.success) {
    return { error: "Vérifiez les champs du formulaire." };
  }
  const ctx = await getRequestAuditContext();
  if (isMfaSetupRateLimited(actor.id, ctx.ipAddress)) {
    return { error: RATE_LIMIT_ERROR };
  }
  const user = await prisma.user.findUnique({
    where: { id: actor.id },
    select: { passwordHash: true, role: true },
  });
  if (!user || user.role !== "SUPER_ADMIN") {
    return { error: FORBIDDEN_ERROR };
  }
  if (!(await verifyPassword(user.passwordHash, parsed.data.password))) {
    registerFailedMfaSetup(actor.id, ctx.ipAddress);
    return { error: GENERIC_ERROR };
  }
  const result = await verifyFactor(
    actor.id,
    parsed.data.code,
    ctx,
    auditActions.MFA_STEP_UP_FAILED,
    async (tx, method, secretId) => {
      await disableMfaEnrollment(tx, { userId: actor.id, secretId });
      await revokeAllSessions(tx, actor.id);
      await writeAuditLog(
        {
          actorId: actor.id,
          action: auditActions.MFA_DISABLED,
          entityType: "User",
          entityId: actor.id,
          metadata: { role: actor.role, method },
          ...ctx,
        },
        tx,
      );
    },
  );
  if (!result.ok) {
    return { error: result.reason === "rate_limited" ? RATE_LIMIT_ERROR : GENERIC_ERROR };
  }
  clearFailedMfaSetup(actor.id, ctx.ipAddress);
  await notifySecurityEvent(actor.email, "MFA_DISABLED");
  // Without MFA the console is closed: next login goes to forced enrollment.
  await clearAdminSessionCookie();
  redirect(adminRoutes.login);
}

export async function signOutEverywhere(): Promise<void> {
  const actor = await requireAdmin();
  const ctx = await getRequestAuditContext();
  await prisma.$transaction(async (tx) => {
    await revokeAllSessions(tx, actor.id);
    await writeAuditLog(
      {
        actorId: actor.id,
        action: auditActions.SESSIONS_REVOKED,
        entityType: "User",
        entityId: actor.id,
        metadata: { surface: "admin" },
        ...ctx,
      },
      tx,
    );
  });
  await notifySecurityEvent(actor.email, "SESSIONS_REVOKED");
  await clearAdminSessionCookie();
  redirect(adminRoutes.login);
}
