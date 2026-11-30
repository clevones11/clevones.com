import "server-only";

import { auditActions, writeAuditLog } from "@/lib/admin/audit";
import { notifySecurityEvent } from "@/lib/auth/security-notify";
import {
  clearAccountFailures,
  consumeQuota,
  getAccountLock,
  isQuotaExhausted,
  RATE_LIMIT_POLICIES,
  registerAccountFailure,
} from "@/lib/security/rate-limit";
import { rateLimitStore } from "@/lib/security/rate-limit-store";

/**
 * Persistent login protection, shared by the console and the portal. The
 * attempt is counted BEFORE the password check (and cleared on success), so
 * parallel guesses cannot race past the threshold. Unknown addresses are
 * counted and locked exactly like real ones.
 */
export async function reserveLoginAttempt(email: string, ipAddress: string | null) {
  if ((await getAccountLock(rateLimitStore, email)).locked) {
    return { allowed: false } as const;
  }
  // Without a trusted client IP there is no per-IP bucket: one shared bucket
  // would let anybody block every login.
  if (ipAddress) {
    // Failures only: successful logins from a shared office address never count.
    if (await isQuotaExhausted(rateLimitStore, RATE_LIMIT_POLICIES.loginIp, ipAddress)) {
      return { allowed: false } as const;
    }
  }
  return { allowed: true, outcome: await registerAccountFailure(rateLimitStore, email) } as const;
}

type Reserved = Extract<Awaited<ReturnType<typeof reserveLoginAttempt>>, { allowed: true }>;

export async function confirmLoginFailure(
  reserved: Reserved,
  account: { id?: string; email: string },
  ctx: { ipAddress: string | null; userAgent: string | null },
) {
  if (ctx.ipAddress) {
    await consumeQuota(rateLimitStore, RATE_LIMIT_POLICIES.loginIp, ctx.ipAddress);
  }
  if (!reserved.outcome.locked) {
    return;
  }
  await writeAuditLog({
    actorId: account.id,
    action: auditActions.ACCOUNT_LOCKED,
    entityType: "User",
    entityId: account.id,
    metadata: {
      known: Boolean(account.id),
      level: reserved.outcome.lockLevel,
      until: reserved.outcome.lockedUntil.toISOString(),
    },
    ...ctx,
  });
  if (account.id) {
    await notifySecurityEvent(account.email, "ACCOUNT_LOCKED");
  }
}

export async function confirmLoginSuccess(email: string) {
  await clearAccountFailures(rateLimitStore, email);
}
