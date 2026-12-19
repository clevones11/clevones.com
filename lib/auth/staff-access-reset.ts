import type { PrismaClient, UserRole } from "@prisma/client";

import { auditActions, writeAuditLog } from "@/lib/admin/audit";
import { ManagedUserError } from "@/lib/auth/managed-users";
import { hashPassword } from "@/lib/auth/password";
import { revokeAllSessions } from "@/lib/auth/revoke-sessions";
import { prisma } from "@/lib/db/prisma";
import { evaluatePasswordStrength } from "@/lib/validation/password-policy";

export type StaffAccessResetInput = {
  /** Removes the authenticator and its recovery codes: enrollment again at next sign-in. */
  resetMfa: boolean;
  /** Temporary password the holder replaces at next sign-in (T105). Null: unchanged. */
  temporaryPassword: string | null;
};

type Actor = { id: string; role: UserRole };
type AuditContext = { ipAddress: string | null; userAgent: string | null };

export function readStaffAccessResetInput(formData: FormData): StaffAccessResetInput {
  const password = formData.get("temporaryPassword");
  const value = typeof password === "string" ? password.slice(0, 256) : "";
  return {
    resetMfa: formData.get("resetMfa") === "true",
    temporaryPassword: formData.get("resetPassword") === "true" ? value : null,
  };
}

/**
 * T106: a SUPER_ADMIN gives a team member (lost phone, forgotten password)
 * a fresh start. Everything happens in one transaction: MFA and/or password
 * reset, every session revoked, sign-in challenges in progress cancelled,
 * one audit entry. The caller checks the step-up.
 */
export async function resetStaffAccess(
  actor: Actor,
  userId: string,
  input: StaffAccessResetInput,
  ctx: AuditContext,
  client: PrismaClient = prisma,
): Promise<{ id: string; email: string }> {
  if (actor.role !== "SUPER_ADMIN") {
    throw new ManagedUserError("Seul un SUPER_ADMIN réinitialise l'accès d'un compte d'équipe.", "FORBIDDEN_ROLE");
  }
  if (!input.resetMfa && input.temporaryPassword === null) {
    throw new ManagedUserError("Choisissez la MFA, le mot de passe ou les deux.", "INVALID_INPUT");
  }
  const user = await client.user.findUnique({
    where: { id: userId },
    select: { id: true, email: true, firstName: true, lastName: true, role: true, accountType: true, status: true },
  });
  if (!user) {
    throw new ManagedUserError("Utilisateur introuvable.", "NOT_FOUND");
  }
  if (user.id === actor.id) {
    throw new ManagedUserError("Vous ne pouvez pas réinitialiser votre propre accès ici.", "FORBIDDEN_TARGET");
  }
  if (user.accountType !== "STAFF" || user.role === "SUPER_ADMIN") {
    throw new ManagedUserError("Seuls les comptes d'équipe (hors SUPER_ADMIN) se réinitialisent ici.", "FORBIDDEN_TARGET");
  }
  if (user.status === "DISABLED") {
    throw new ManagedUserError("Ce compte est désactivé.", "FORBIDDEN_TARGET");
  }

  let passwordHash: string | null = null;
  if (input.temporaryPassword !== null) {
    const issues = evaluatePasswordStrength(input.temporaryPassword, user);
    if (issues.length > 0) {
      throw new ManagedUserError(issues.map((issue) => issue.message).join(" "), "INVALID_INPUT");
    }
    passwordHash = await hashPassword(input.temporaryPassword);
  }

  await client.$transaction(async (tx) => {
    if (input.resetMfa) {
      // Recovery codes go with the secret (cascade).
      await tx.userMfaSecret.deleteMany({ where: { userId: user.id } });
      await tx.user.update({ where: { id: user.id }, data: { mfaEnabled: false } });
    }
    if (passwordHash) {
      await tx.user.update({ where: { id: user.id }, data: { passwordHash, passwordChangeRequired: true } });
    }
    await tx.mfaChallenge.updateMany({
      where: { userId: user.id, consumedAt: null, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    await revokeAllSessions(tx, user.id);
    await writeAuditLog(
      {
        actorId: actor.id,
        action: auditActions.STAFF_ACCESS_RESET,
        entityType: "User",
        entityId: user.id,
        metadata: { email: user.email, mfa: input.resetMfa, password: passwordHash !== null },
        ...ctx,
      },
      tx,
    );
  });
  return { id: user.id, email: user.email };
}
