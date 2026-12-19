import type { PrismaClient } from "@prisma/client";

import { auditActions, writeAuditLog } from "@/lib/admin/audit";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import { revokeAllSessions } from "@/lib/auth/revoke-sessions";
import { prisma } from "@/lib/db/prisma";
import { evaluatePasswordStrength } from "@/lib/validation/password-policy";

/**
 * Password change by the account holder (T105). Mandatory after an account
 * is created by an administrator: until then, every session getter refuses
 * the account (see require-admin, require-portal, workspace/session).
 */

export type PasswordChangeInput = {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
};

export type PasswordChangeSurface = "admin" | "workspace" | "portal";

export type PasswordChangeResult =
  | { ok: true }
  | { ok: false; reason: "current" | "invalid"; messages: string[] };

const MAX_INPUT = 256;

export function readPasswordChangeInput(formData: FormData): PasswordChangeInput {
  const field = (name: string) => {
    const value = formData.get(name);
    return typeof value === "string" ? value.slice(0, MAX_INPUT) : "";
  };
  return {
    currentPassword: field("currentPassword"),
    newPassword: field("newPassword"),
    confirmPassword: field("confirmPassword"),
  };
}

/** Rules that do not need the stored hash. French messages, like the policy. */
export function passwordChangeIssues(
  input: PasswordChangeInput,
  context: { email: string; firstName: string; lastName: string },
): string[] {
  const issues = evaluatePasswordStrength(input.newPassword, context).map((issue) => issue.message);
  if (input.newPassword !== input.confirmPassword) {
    issues.push("Les deux saisies du nouveau mot de passe sont différentes.");
  }
  if (input.newPassword !== "" && input.newPassword === input.currentPassword) {
    issues.push("Le nouveau mot de passe doit être différent de l'actuel.");
  }
  return issues;
}

/**
 * Verifies the current password, applies the policy, stores the new hash,
 * clears `passwordChangeRequired` and revokes every other session. The caller
 * re-issues its own session cookie with the new session version.
 */
export async function changeOwnPassword(
  userId: string,
  input: PasswordChangeInput,
  surface: PasswordChangeSurface,
  ctx: { ipAddress?: string | null; userAgent?: string | null },
  client: PrismaClient = prisma,
): Promise<PasswordChangeResult> {
  const user = await client.user.findUnique({
    where: { id: userId },
    select: { id: true, email: true, firstName: true, lastName: true, passwordHash: true, passwordChangeRequired: true },
  });
  if (!user || !(await verifyPassword(user.passwordHash, input.currentPassword))) {
    await writeAuditLog(
      {
        actorId: userId,
        action: auditActions.PASSWORD_CHANGE_FAILED,
        entityType: "User",
        entityId: userId,
        metadata: { surface, reason: "current_password" },
        ...ctx,
      },
      client,
    );
    return { ok: false, reason: "current", messages: ["Mot de passe actuel incorrect."] };
  }
  const issues = passwordChangeIssues(input, user);
  if (issues.length > 0) {
    return { ok: false, reason: "invalid", messages: issues };
  }
  const passwordHash = await hashPassword(input.newPassword);
  await client.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: user.id },
      data: { passwordHash, passwordChangeRequired: false },
    });
    await revokeAllSessions(tx, user.id);
    await writeAuditLog(
      {
        actorId: user.id,
        action: auditActions.PASSWORD_CHANGED,
        entityType: "User",
        entityId: user.id,
        metadata: { surface, required: user.passwordChangeRequired },
        ...ctx,
      },
      tx,
    );
  });
  return { ok: true };
}
