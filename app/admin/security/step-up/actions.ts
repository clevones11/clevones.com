"use server";

import { redirect } from "next/navigation";

import type { MfaCodeState } from "@/components/auth/mfa-code-form";
import { auditActions, writeAuditLog } from "@/lib/admin/audit";
import { verifyFactor } from "@/lib/auth/mfa-operations";
import { getRequestAuditContext } from "@/lib/auth/request-context";
import { requireAdmin } from "@/lib/auth/require-admin";
import { safeAdminCallbackUrl } from "@/lib/auth/routes";
import { setAdminSessionCookie } from "@/lib/auth/session";
import { nowSeconds } from "@/lib/auth/step-up";

export async function confirmAdminStepUp(
  _state: MfaCodeState,
  formData: FormData,
): Promise<MfaCodeState> {
  const actor = await requireAdmin();
  const ctx = await getRequestAuditContext();
  const result = await verifyFactor(
    actor.id,
    String(formData.get("code") ?? ""),
    ctx,
    auditActions.MFA_STEP_UP_FAILED,
    async (tx, method) => {
      await writeAuditLog(
        {
          actorId: actor.id,
          action: auditActions.MFA_STEP_UP_SUCCESS,
          entityType: "User",
          entityId: actor.id,
          metadata: { method },
          ...ctx,
        },
        tx,
      );
    },
  );
  if (!result.ok) {
    return {
      error:
        result.reason === "rate_limited"
          ? "Trop de tentatives. Réessayez dans quelques minutes."
          : "Code incorrect ou déjà utilisé.",
    };
  }
  await setAdminSessionCookie({
    sub: actor.id,
    email: actor.email,
    role: actor.role,
    mfaAt: nowSeconds(),
  });
  redirect(safeAdminCallbackUrl(String(formData.get("next") ?? "")));
}
