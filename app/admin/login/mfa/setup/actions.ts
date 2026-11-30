"use server";

import type { EnrollmentState } from "@/components/auth/mfa-enrollment-steps";
import { trackAnalyticsEvent } from "@/lib/analytics/track";
import { getAdminAccessDenialReason, isAdminRole } from "@/lib/auth/admin-access";
import { consumeMfaChallenge, registerMfaChallengeFailure } from "@/lib/auth/mfa-consume";
import { ADMIN_ENROLL_FLOW, clearMfaFlow, readMfaFlow } from "@/lib/auth/mfa-flow";
import { beginEnrollment, confirmEnrollment } from "@/lib/auth/mfa-operations";
import { getRequestAuditContext } from "@/lib/auth/request-context";
import { safeAdminCallbackUrl } from "@/lib/auth/routes";
import { notifySecurityEvent } from "@/lib/auth/security-notify";
import { setAdminSessionCookie } from "@/lib/auth/session";
import { nowSeconds } from "@/lib/auth/step-up";
import { prisma } from "@/lib/db/prisma";
import { adminMfaConfirmSchema } from "@/lib/validation/admin-auth";

const EXPIRED = "La configuration a expiré. Reconnectez-vous pour recommencer.";
const INVALID = "Code incorrect. Vérifiez l'heure de votre téléphone et réessayez.";
const UNAVAILABLE = "La configuration MFA est temporairement indisponible. Réessayez plus tard.";

/** The enrollment token only opens this page: no console session exists yet. */
async function loadEnrollingAdmin() {
  const challenge = await readMfaFlow(ADMIN_ENROLL_FLOW);
  if (!challenge) {
    return null;
  }
  const user = await prisma.user.findUnique({
    where: { id: challenge.userId },
    select: { id: true, email: true, role: true, status: true, mfaEnabled: true },
  });
  if (!user || user.mfaEnabled || getAdminAccessDenialReason(user) || !isAdminRole(user.role)) {
    return null;
  }
  return { challenge, user: { ...user, role: user.role } };
}

export async function startForcedEnrollment(): Promise<EnrollmentState> {
  const loaded = await loadEnrollingAdmin();
  if (!loaded) {
    return { error: EXPIRED };
  }
  try {
    return await beginEnrollment(loaded.user, await getRequestAuditContext());
  } catch {
    return { error: UNAVAILABLE };
  }
}

export async function confirmForcedEnrollment(
  _state: EnrollmentState,
  formData: FormData,
): Promise<EnrollmentState> {
  const loaded = await loadEnrollingAdmin();
  if (!loaded) {
    return { error: EXPIRED };
  }
  const { challenge, user } = loaded;
  const ref = { id: challenge.id, userId: user.id, purpose: ADMIN_ENROLL_FLOW.purpose };
  const parsed = adminMfaConfirmSchema.safeParse({ code: formData.get("code") });
  try {
    const result = parsed.success
      ? await confirmEnrollment(user.id, parsed.data.code, await getRequestAuditContext(), async (tx) => {
          await tx.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
          return consumeMfaChallenge(tx, ref);
        })
      : ({ ok: false, reason: "invalid" } as const);
    if (!result.ok) {
      if (result.reason === "expired") {
        return { error: EXPIRED };
      }
      const outcome = await registerMfaChallengeFailure(prisma, ref);
      return { error: outcome === "counted" ? INVALID : EXPIRED };
    }

    await notifySecurityEvent(user.email, "MFA_ENABLED");
    await clearMfaFlow(ADMIN_ENROLL_FLOW);
    await setAdminSessionCookie({
      sub: user.id,
      email: user.email,
      role: user.role,
      mfaAt: nowSeconds(),
    });
    await trackAnalyticsEvent({ name: "ADMIN_LOGIN", path: "/admin/login/mfa/setup", actorId: user.id });
    return {
      recoveryCodes: result.recoveryCodes,
      continueHref: safeAdminCallbackUrl(challenge.callbackUrl),
    };
  } catch {
    return { error: UNAVAILABLE };
  }
}
