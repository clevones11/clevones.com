"use server";

import { redirect } from "next/navigation";

import type { MfaCodeState } from "@/components/auth/mfa-code-form";
import { auditActions, writeAuditLog } from "@/lib/admin/audit";
import { verifyFactor } from "@/lib/auth/mfa-operations";
import { getRequestAuditContext } from "@/lib/auth/request-context";
import { getWorkspacePage } from "@/lib/workspace/page";
import { safeWorkspaceCallbackUrl } from "@/lib/workspace/routes";
import { requireStaffMutation, setStaffSessionCookie } from "@/lib/workspace/session";

export async function confirmStaffStepUp(_state: MfaCodeState, formData: FormData): Promise<MfaCodeState> {
  const actor = await requireStaffMutation();
  const ctx = await getRequestAuditContext();
  const result = await verifyFactor(
    actor.id,
    String(formData.get("code") ?? ""),
    ctx,
    auditActions.MFA_STEP_UP_FAILED,
    (tx, method) =>
      writeAuditLog(
        {
          actorId: actor.id,
          action: auditActions.MFA_STEP_UP_SUCCESS,
          entityType: "User",
          entityId: actor.id,
          metadata: { method, surface: "workspace" },
          ...ctx,
        },
        tx,
      ),
  );
  if (!result.ok) {
    const { t } = await getWorkspacePage();
    return { error: result.reason === "rate_limited" ? t.errors.rate_limited : t.errors.code };
  }
  await setStaffSessionCookie(actor.id);
  redirect(safeWorkspaceCallbackUrl(String(formData.get("next") ?? "")));
}
