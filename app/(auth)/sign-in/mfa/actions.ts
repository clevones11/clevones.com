"use server";

import { redirect } from "next/navigation";

import type { MfaCodeState } from "@/components/auth/mfa-code-form";
import { auditActions, writeAuditLog } from "@/lib/admin/audit";
import { consumeMfaChallenge, registerMfaChallengeFailure } from "@/lib/auth/mfa-consume";
import { clearMfaFlow, PORTAL_LOGIN_FLOW, readMfaFlow } from "@/lib/auth/mfa-flow";
import { rejectFactor, verifyFactor } from "@/lib/auth/mfa-operations";
import { canSignInAsPortalUser } from "@/lib/auth/portal-access";
import { setPortalSessionCookie } from "@/lib/auth/portal-session";
import { getRequestAuditContext } from "@/lib/auth/request-context";
import { safePortalCallbackUrl } from "@/lib/auth/routes";
import { nowSeconds } from "@/lib/auth/step-up";
import { prisma } from "@/lib/db/prisma";

const GENERIC_ERROR = "Code incorrect ou vérification expirée. Reconnectez-vous si nécessaire.";

export async function verifyPortalMfa(
  _state: MfaCodeState,
  formData: FormData,
): Promise<MfaCodeState> {
  const challenge = await readMfaFlow(PORTAL_LOGIN_FLOW);
  if (!challenge) {
    return { error: GENERIC_ERROR };
  }
  const user = await prisma.user.findUnique({
    where: { id: challenge.userId },
    select: { id: true, email: true, role: true, status: true, accountType: true },
  });
  if (!user || !canSignInAsPortalUser(user)) {
    return { error: GENERIC_ERROR };
  }
  const ctx = await getRequestAuditContext();
  const ref = { id: challenge.id, userId: user.id, purpose: PORTAL_LOGIN_FLOW.purpose };
  const result = await verifyFactor(
    user.id,
    String(formData.get("code") ?? ""),
    ctx,
    auditActions.MFA_LOGIN_FAILED,
    async (tx, method) => {
      if (!(await consumeMfaChallenge(tx, ref))) {
        rejectFactor();
      }
      await tx.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
      await writeAuditLog(
        {
          actorId: user.id,
          action: auditActions.MFA_LOGIN_SUCCESS,
          entityType: "User",
          entityId: user.id,
          metadata: { role: user.role, method, surface: "portal" },
          ...ctx,
        },
        tx,
      );
    },
  );
  if (!result.ok) {
    if (result.reason === "rate_limited") {
      return { error: "Trop de tentatives de vérification. Réessayez dans quelques minutes." };
    }
    if ((await registerMfaChallengeFailure(prisma, ref)) !== "counted") {
      await clearMfaFlow(PORTAL_LOGIN_FLOW);
    }
    return { error: GENERIC_ERROR };
  }
  await clearMfaFlow(PORTAL_LOGIN_FLOW);
  await setPortalSessionCookie({ sub: user.id, email: user.email, role: "USER", mfaAt: nowSeconds() });
  redirect(safePortalCallbackUrl(challenge.callbackUrl));
}
