"use server";

import { redirect } from "next/navigation";

import type { MfaCodeState } from "@/components/auth/mfa-code-form";
import type { EnrollmentState } from "@/components/auth/mfa-enrollment-steps";
import { auditActions, writeAuditLog } from "@/lib/admin/audit";
import { confirmLoginFailure, confirmLoginSuccess, reserveLoginAttempt } from "@/lib/auth/login-guard";
import { consumeMfaChallenge, registerMfaChallengeFailure } from "@/lib/auth/mfa-consume";
import {
  WORKSPACE_ENROLL_FLOW,
  WORKSPACE_LOGIN_FLOW,
  clearMfaFlow,
  issueMfaFlow,
  readMfaFlow,
  type MfaFlow,
} from "@/lib/auth/mfa-flow";
import { beginEnrollment, confirmEnrollment, rejectFactor, verifyFactor } from "@/lib/auth/mfa-operations";
import { verifyPassword, verifyPasswordAgainstDummy } from "@/lib/auth/password";
import { getRequestAuditContext } from "@/lib/auth/request-context";
import { notifySecurityEvent } from "@/lib/auth/security-notify";
import { prisma } from "@/lib/db/prisma";
import { adminLoginSchema, adminMfaConfirmSchema } from "@/lib/validation/admin-auth";
import type { WorkspaceActionState } from "@/lib/workspace/action-state";
import { getWorkspacePage } from "@/lib/workspace/page";
import { getStaffDenialReason } from "@/lib/workspace/roles";
import { safeWorkspaceCallbackUrl, workspaceRoutes } from "@/lib/workspace/routes";
import { assertWorkspaceMutation, clearStaffSessionCookie, setStaffSessionCookie } from "@/lib/workspace/session";

/** Password, then always a second factor: verified, or enrolled at the first login. */
export async function loginStaff(_state: WorkspaceActionState, formData: FormData): Promise<WorkspaceActionState> {
  await assertWorkspaceMutation();
  const parsed = adminLoginSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
    callbackUrl: formData.get("callbackUrl") ?? undefined,
  });
  if (!parsed.success) {
    return { error: "invalid" };
  }
  const { email, password, callbackUrl } = parsed.data;
  const ctx = await getRequestAuditContext();
  const auditFailure = (reason: string, actorId?: string) =>
    writeAuditLog({
      actorId,
      action: auditActions.AUTH_LOGIN_FAILURE,
      entityType: "User",
      entityId: actorId,
      metadata: { email, reason, surface: "workspace" },
      ...ctx,
    });

  let next: string;
  try {
    const attempt = await reserveLoginAttempt(email, ctx.ipAddress);
    if (!attempt.allowed) {
      await verifyPasswordAgainstDummy(password);
      await auditFailure("rate_limited");
      return { error: "rate_limited" };
    }
    const user = await prisma.user.findUnique({
      where: { email },
      select: { id: true, passwordHash: true, accountType: true, staffRole: true, status: true, mfaEnabled: true },
    });
    const passwordMatches = user
      ? await verifyPassword(user.passwordHash, password)
      : (await verifyPasswordAgainstDummy(password), false);
    const denial = !user ? "unknown_user" : !passwordMatches ? "invalid_password" : getStaffDenialReason(user);
    if (!user || denial) {
      await confirmLoginFailure(attempt, { id: user?.id, email }, ctx);
      await auditFailure(denial ?? "unknown_user", user?.id);
      // One message for every cause: it must not reveal which accounts exist.
      return { error: "credentials" };
    }
    await confirmLoginSuccess(email);
    await clearStaffSessionCookie();
    await issueMfaFlow(user.mfaEnabled ? WORKSPACE_LOGIN_FLOW : WORKSPACE_ENROLL_FLOW, user.id, safeWorkspaceCallbackUrl(callbackUrl));
    next = user.mfaEnabled ? workspaceRoutes.mfaVerify : workspaceRoutes.mfaSetup;
  } catch {
    return { error: "unavailable" };
  }
  redirect(next);
}

async function loadFlow(flow: MfaFlow, mfaEnabled: boolean) {
  const challenge = await readMfaFlow(flow);
  if (!challenge) {
    return null;
  }
  const user = await prisma.user.findUnique({
    where: { id: challenge.userId },
    select: { id: true, email: true, role: true, accountType: true, staffRole: true, status: true, mfaEnabled: true },
  });
  if (!user || user.mfaEnabled !== mfaEnabled || getStaffDenialReason(user)) {
    return null;
  }
  return { challenge, user, ref: { id: challenge.id, userId: user.id, purpose: flow.purpose } };
}

export async function verifyStaffMfa(_state: MfaCodeState, formData: FormData): Promise<MfaCodeState> {
  await assertWorkspaceMutation();
  const { t } = await getWorkspacePage();
  const loaded = await loadFlow(WORKSPACE_LOGIN_FLOW, true);
  if (!loaded) {
    return { error: t.errors.code };
  }
  const { challenge, user, ref } = loaded;
  const ctx = await getRequestAuditContext();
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
          metadata: { role: user.staffRole ?? "", method, surface: "workspace" },
          ...ctx,
        },
        tx,
      );
    },
  );
  if (!result.ok) {
    if (result.reason === "rate_limited") {
      return { error: t.errors.rate_limited };
    }
    if ((await registerMfaChallengeFailure(prisma, ref)) !== "counted") {
      await clearMfaFlow(WORKSPACE_LOGIN_FLOW);
    }
    return { error: t.errors.code };
  }
  await clearMfaFlow(WORKSPACE_LOGIN_FLOW);
  await setStaffSessionCookie(user.id);
  redirect(safeWorkspaceCallbackUrl(challenge.callbackUrl));
}

export async function startStaffEnrollment(): Promise<EnrollmentState> {
  await assertWorkspaceMutation();
  const { t } = await getWorkspacePage();
  const loaded = await loadFlow(WORKSPACE_ENROLL_FLOW, false);
  if (!loaded) {
    return { error: t.errors.enrollment_expired };
  }
  try {
    return await beginEnrollment(loaded.user, await getRequestAuditContext());
  } catch {
    return { error: t.errors.unavailable };
  }
}

export async function confirmStaffEnrollment(_state: EnrollmentState, formData: FormData): Promise<EnrollmentState> {
  await assertWorkspaceMutation();
  const { t } = await getWorkspacePage();
  const loaded = await loadFlow(WORKSPACE_ENROLL_FLOW, false);
  if (!loaded) {
    return { error: t.errors.enrollment_expired };
  }
  const { challenge, user, ref } = loaded;
  const parsed = adminMfaConfirmSchema.safeParse({ code: formData.get("code") });
  try {
    const result = parsed.success
      ? await confirmEnrollment(user.id, parsed.data.code, await getRequestAuditContext(), async (tx) => {
          await tx.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
          return consumeMfaChallenge(tx, ref);
        })
      : ({ ok: false, reason: "invalid" } as const);
    if (!result.ok) {
      const retry = result.reason === "invalid" && (await registerMfaChallengeFailure(prisma, ref)) === "counted";
      return { error: retry ? t.errors.enrollment_code : t.errors.enrollment_expired };
    }
    await notifySecurityEvent(user.email, "MFA_ENABLED");
    await clearMfaFlow(WORKSPACE_ENROLL_FLOW);
    await setStaffSessionCookie(user.id);
    return { recoveryCodes: result.recoveryCodes, continueHref: safeWorkspaceCallbackUrl(challenge.callbackUrl) };
  } catch {
    return { error: t.errors.unavailable };
  }
}
