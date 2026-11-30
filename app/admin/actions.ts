"use server";

import { redirect } from "next/navigation";

import { auditActions, writeAuditLog } from "@/lib/admin/audit";
import {
  canAccessAdminConsole,
  getAdminAccessDenialReason,
  isAdminRole,
} from "@/lib/auth/admin-access";
import { clearMfaChallengeCookie, issueMfaChallenge } from "@/lib/auth/mfa-challenge";
import { ADMIN_ENROLL_FLOW, clearMfaFlow, issueMfaFlow } from "@/lib/auth/mfa-flow";
import {
  clearFailedLogins,
  getLoginRateLimitKey,
  isLoginRateLimited,
  registerFailedLogin,
} from "@/lib/auth/rate-limit";
import {
  confirmLoginFailure,
  confirmLoginSuccess,
  reserveLoginAttempt,
} from "@/lib/auth/login-guard";
import { getRequestAuditContext } from "@/lib/auth/request-context";
import { adminRoutes, safeAdminCallbackUrl } from "@/lib/auth/routes";
import {
  hashPassword,
  verifyPassword,
  verifyPasswordAgainstDummy,
} from "@/lib/auth/password";
import { getOptionalAdminActor } from "@/lib/auth/require-admin";
import {
  clearAdminSessionCookie,
} from "@/lib/auth/session";
import { prisma } from "@/lib/db/prisma";
import {
  adminLoginSchema,
  formatZodFieldErrors,
} from "@/lib/validation/admin-auth";

const GENERIC_LOGIN_ERROR =
  "Identifiants incorrects ou accès administratif refusé.";
const RATE_LIMIT_ERROR =
  "Trop de tentatives de connexion. Réessayez dans quelques minutes.";

export type AdminLoginState = {
  error?: string;
  fieldErrors?: {
    email?: string;
    password?: string;
  };
};

async function recordLoginFailure(
  reason: string,
  email: string,
  ipAddress: string | null,
  userAgent: string | null,
  actorId?: string,
) {
  await writeAuditLog({
    actorId,
    action: auditActions.AUTH_LOGIN_FAILURE,
    entityType: "User",
    entityId: actorId,
    metadata: { email, reason },
    ipAddress,
    userAgent,
  });
}

export async function loginAdmin(
  _previousState: AdminLoginState,
  formData: FormData,
): Promise<AdminLoginState> {
  const parsed = adminLoginSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
    callbackUrl: formData.get("callbackUrl") ?? undefined,
  });

  if (!parsed.success) {
    return {
      error: "Vérifiez les champs du formulaire.",
      fieldErrors: formatZodFieldErrors(parsed.error),
    };
  }

  const { email, password, callbackUrl } = parsed.data;
  const { ipAddress, userAgent } = await getRequestAuditContext();
  const rateLimitKey = getLoginRateLimitKey(email, ipAddress);
  let mfaRedirect = false;

  if (isLoginRateLimited(rateLimitKey)) {
    await recordLoginFailure(
      "rate_limited",
      email,
      ipAddress,
      userAgent,
    );
    return { error: RATE_LIMIT_ERROR };
  }

  try {
    const attempt = await reserveLoginAttempt(email, ipAddress);
    if (!attempt.allowed) {
      await verifyPasswordAgainstDummy(password);
      await recordLoginFailure("rate_limited", email, ipAddress, userAgent);
      return { error: RATE_LIMIT_ERROR };
    }

    const user = await prisma.user.findUnique({
      where: { email },
      include: {
        mfaSecret: {
          select: {
            id: true,
            pending: true,
          },
        },
      },
    });

    if (!user) {
      await verifyPasswordAgainstDummy(password);
      registerFailedLogin(rateLimitKey);
      await confirmLoginFailure(attempt, { email }, { ipAddress, userAgent });
      await recordLoginFailure("unknown_user", email, ipAddress, userAgent);
      return { error: GENERIC_LOGIN_ERROR };
    }

    const passwordMatches = await verifyPassword(user.passwordHash, password);
    if (!passwordMatches) {
      registerFailedLogin(rateLimitKey);
      await confirmLoginFailure(attempt, { id: user.id, email }, { ipAddress, userAgent });
      await recordLoginFailure(
        "invalid_password",
        email,
        ipAddress,
        userAgent,
        user.id,
      );
      return { error: GENERIC_LOGIN_ERROR };
    }

    const denialReason = getAdminAccessDenialReason(user);
    if (denialReason || !canAccessAdminConsole(user) || !isAdminRole(user.role)) {
      registerFailedLogin(rateLimitKey);
      await confirmLoginFailure(attempt, { id: user.id, email }, { ipAddress, userAgent });
      await recordLoginFailure(
        denialReason ?? "access_denied",
        email,
        ipAddress,
        userAgent,
        user.id,
      );
      return { error: GENERIC_LOGIN_ERROR };
    }

    if (user.mfaEnabled) {
      if (!user.mfaSecret || user.mfaSecret.pending) {
        registerFailedLogin(rateLimitKey);
        await recordLoginFailure(
          "mfa_secret_missing",
          email,
          ipAddress,
          userAgent,
          user.id,
        );
        return { error: GENERIC_LOGIN_ERROR };
      }

      await clearAdminSessionCookie();
      await clearMfaFlow(ADMIN_ENROLL_FLOW);
      await issueMfaChallenge({
        userId: user.id,
        callbackUrl: safeAdminCallbackUrl(callbackUrl),
      });
      clearFailedLogins(rateLimitKey);
    await confirmLoginSuccess(email);
      mfaRedirect = true;
    } else {
      // MFA is mandatory: no console session, only a single-use enrollment token.
      await clearAdminSessionCookie();
      await clearMfaChallengeCookie();
      await issueMfaFlow(ADMIN_ENROLL_FLOW, user.id, safeAdminCallbackUrl(callbackUrl));
      await writeAuditLog({
        actorId: user.id,
        action: auditActions.MFA_ENROLLMENT_REQUIRED,
        entityType: "User",
        entityId: user.id,
        metadata: { role: user.role },
        ipAddress,
        userAgent,
      });
      clearFailedLogins(rateLimitKey);
    await confirmLoginSuccess(email);
    }
  } catch {
    return {
      error:
        "La connexion administrative est temporairement indisponible. Réessayez plus tard.",
    };
  }

  if (mfaRedirect) {
    redirect(adminRoutes.mfaVerify);
  }

  redirect(adminRoutes.mfaSetup);
}

export async function logoutAdmin() {
  const actor = await getOptionalAdminActor();
  if (!actor) {
    await clearMfaChallengeCookie();
    await clearAdminSessionCookie();
    redirect(adminRoutes.login);
  }

  const { ipAddress, userAgent } = await getRequestAuditContext();

  await writeAuditLog({
    actorId: actor.id,
    action: auditActions.ADMIN_LOGOUT,
    entityType: "User",
    entityId: actor.id,
    metadata: { email: actor.email, role: actor.role },
    ipAddress,
    userAgent,
  });

  await clearMfaChallengeCookie();
  await clearAdminSessionCookie();
  redirect(adminRoutes.login);
}

export async function assertNoPublicAdminProvisioning() {
  void hashPassword;
}
