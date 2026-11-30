import "server-only";

import type { Prisma } from "@prisma/client";

import { auditActions, writeAuditLog, type AuditAction } from "@/lib/admin/audit";
import { consumeRecoveryCode, consumeTotpStep } from "@/lib/auth/mfa-consume";
import { decryptUtf8 } from "@/lib/auth/mfa-crypto";
import {
  confirmPendingEnrollment,
  isPendingEnrollmentExpired,
  replacePendingEnrollment,
} from "@/lib/auth/mfa-enrollment";
import {
  clearPersistentMfaFailures,
  isPersistentMfaRateLimited,
  registerPersistentMfaFailure,
} from "@/lib/auth/mfa-rate-limit";
import {
  findMatchingRecoveryCode,
  generateRecoveryCodes,
  hashRecoveryCodes,
  isWellFormedRecoveryCode,
} from "@/lib/auth/mfa-recovery";
import { createTotpEnrollment, isWellFormedTotpCode, verifyTotpCode } from "@/lib/auth/mfa-totp";
import { prisma } from "@/lib/db/prisma";

/** MFA operations shared by the admin console and the client portal. */

export type MfaAuditContext = { ipAddress: string | null; userAgent: string | null };
type Tx = Prisma.TransactionClient;

export async function beginEnrollment(
  user: { id: string; email: string; role: string },
  ctx: MfaAuditContext,
) {
  const enrollment = await createTotpEnrollment(user.email, user.id);
  await prisma.$transaction(async (tx: Tx) => {
    await replacePendingEnrollment(tx, { userId: user.id, encrypted: enrollment.encrypted });
    await writeAuditLog(
      {
        actorId: user.id,
        action: auditActions.MFA_ENROLLMENT_STARTED,
        entityType: "User",
        entityId: user.id,
        metadata: { role: user.role },
        ...ctx,
      },
      tx,
    );
  });
  return { manualKey: enrollment.secretBase32, qrDataUrl: enrollment.qrDataUrl };
}

export type ConfirmResult =
  | { ok: true; recoveryCodes: string[] }
  | { ok: false; reason: "invalid" | "expired" };

/** `extra` joins the transaction; returning false aborts everything. */
export async function confirmEnrollment(
  userId: string,
  code: string,
  ctx: MfaAuditContext,
  extra?: (tx: Tx) => Promise<boolean>,
): Promise<ConfirmResult> {
  const user = await prisma.user.findUnique({ where: { id: userId }, include: { mfaSecret: true } });
  const secret = user?.mfaSecret;
  if (!user || user.mfaEnabled || !secret?.pending || isPendingEnrollmentExpired(secret)) {
    return { ok: false, reason: "expired" };
  }
  const totp = verifyTotpCode(decryptUtf8(secret, user.id, secret.keyVersion), code);
  if (!totp.ok) {
    await writeAuditLog({
      actorId: userId,
      action: auditActions.MFA_ENROLLMENT_FAILED,
      entityType: "User",
      entityId: userId,
      metadata: { reason: "invalid_code" },
      ...ctx,
    });
    return { ok: false, reason: "invalid" };
  }

  const recoveryCodes = generateRecoveryCodes();
  const recoveryHashes = hashRecoveryCodes(recoveryCodes);
  try {
    await prisma.$transaction(async (tx: Tx) => {
      const confirmed = await confirmPendingEnrollment(tx, {
        userId,
        secretId: secret.id,
        verifiedStep: totp.step,
        recoveryHashes,
      });
      if (!confirmed || (extra && !(await extra(tx)))) {
        throw new Error("enrollment_expired");
      }
      await writeAuditLog(
        {
          actorId: userId,
          action: auditActions.MFA_ENABLED,
          entityType: "User",
          entityId: userId,
          metadata: { role: user.role },
          ...ctx,
        },
        tx,
      );
    });
  } catch (error) {
    if (error instanceof Error && error.message === "enrollment_expired") {
      return { ok: false, reason: "expired" };
    }
    throw error;
  }
  return { ok: true, recoveryCodes };
}

export type FactorResult =
  | { ok: true; method: "totp" | "recovery" }
  | { ok: false; reason: "rate_limited" | "invalid" };

/**
 * Verify and burn one factor (TOTP step or recovery code), atomically with
 * `onSuccess`. Failures count against the persistent user/IP limits.
 */
export async function verifyFactor(
  userId: string,
  submitted: string,
  ctx: MfaAuditContext,
  failureAction: AuditAction,
  onSuccess: (tx: Tx, method: "totp" | "recovery", secretId: string) => Promise<void>,
): Promise<FactorResult> {
  const audit = (reason: string) =>
    writeAuditLog({
      actorId: userId,
      action: failureAction,
      entityType: "User",
      entityId: userId,
      metadata: { reason },
      ...ctx,
    });

  if (await isPersistentMfaRateLimited(prisma, userId, ctx.ipAddress)) {
    await audit("rate_limited");
    return { ok: false, reason: "rate_limited" };
  }

  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: {
      mfaSecret: {
        include: {
          recoveryCodes: {
            where: { usedAt: null },
            select: { id: true, codeHash: true, secretId: true },
          },
        },
      },
    },
  });
  const secret = user?.mfaSecret;
  const code = submitted.trim();
  let step: number | null = null;
  let codeId: string | null = null;
  if (user?.mfaEnabled && user.status === "ACTIVE" && secret && !secret.pending) {
    if (isWellFormedTotpCode(code)) {
      const totp = verifyTotpCode(decryptUtf8(secret, user.id, secret.keyVersion), code);
      step = totp.ok ? totp.step : null;
    } else if (isWellFormedRecoveryCode(code)) {
      codeId = findMatchingRecoveryCode(secret.recoveryCodes, code)?.id ?? null;
    }
  }

  if (secret && (step !== null || codeId !== null)) {
    const method = codeId ? "recovery" : "totp";
    try {
      await prisma.$transaction(async (tx: Tx) => {
        const consumed = codeId
          ? await consumeRecoveryCode(tx, { codeId, secretId: secret.id })
          : await consumeTotpStep(tx, { userId, secretId: secret.id, verifiedStep: step! });
        if (!consumed) {
          throw new Error("factor_unusable");
        }
        if (codeId) {
          await writeAuditLog(
            {
              actorId: userId,
              action: auditActions.MFA_RECOVERY_CODE_USED,
              entityType: "User",
              entityId: userId,
              metadata: { method },
              ...ctx,
            },
            tx,
          );
        }
        await onSuccess(tx, method, secret.id);
      });
      await clearPersistentMfaFailures(prisma, userId, ctx.ipAddress);
      return { ok: true, method };
    } catch (error) {
      if (!(error instanceof Error) || error.message !== "factor_unusable") {
        throw error;
      }
    }
  }

  await registerPersistentMfaFailure(prisma, userId, ctx.ipAddress);
  await audit("invalid_code");
  return { ok: false, reason: "invalid" };
}

/** Throw inside `onSuccess` to roll back and count the attempt as a failure. */
export function rejectFactor(): never {
  throw new Error("factor_unusable");
}

/** Replace every recovery code; must run inside `verifyFactor.onSuccess`. */
export async function replaceRecoveryCodes(tx: Tx, userId: string, secretId: string, ctx: MfaAuditContext) {
  const codes = generateRecoveryCodes();
  await tx.mfaRecoveryCode.deleteMany({ where: { secretId } });
  await tx.mfaRecoveryCode.createMany({
    data: hashRecoveryCodes(codes).map((codeHash) => ({ secretId, codeHash })),
  });
  await writeAuditLog(
    {
      actorId: userId,
      action: auditActions.MFA_RECOVERY_CODES_REGENERATED,
      entityType: "User",
      entityId: userId,
      metadata: { count: codes.length },
      ...ctx,
    },
    tx,
  );
  return codes;
}
