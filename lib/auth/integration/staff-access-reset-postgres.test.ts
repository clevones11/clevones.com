// T106 : réinitialisation de l'accès d'un compte d'équipe par le SUPER_ADMIN, en PostgreSQL.
// Données fictives uniquement.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";

import { PrismaClient } from "@prisma/client";

import { resolveMfaTestDatabaseUrl } from "@/lib/auth/integration/mfa-test-database-url";
import { verifyPassword } from "@/lib/auth/password";
import { resetStaffAccess } from "@/lib/auth/staff-access-reset";

const url = resolveMfaTestDatabaseUrl();
const ctx = { ipAddress: null, userAgent: null };
const TEMPORARY = "Provisoire-Equipe-2026!";

test("SUPER_ADMIN : MFA et mot de passe réinitialisés, sessions et défis révoqués, audit", { skip: !url }, async () => {
  const prisma = new PrismaClient({ datasources: { db: { url: url! } } });
  const suffix = randomUUID();
  const make = (name: string, data: Record<string, unknown>) =>
    prisma.user.create({
      data: {
        email: `${name}-${suffix}@example.test`,
        passwordHash: "x",
        firstName: name,
        lastName: "Fictif",
        status: "ACTIVE",
        accountType: "STAFF",
        ...data,
      },
    });
  const boss = await make("boss", { role: "SUPER_ADMIN" });
  const admin = await make("tech", { role: "ADMIN", mfaEnabled: true });
  const member = await make("membre", { role: "USER", staffRole: "STAFF_MEMBER", mfaEnabled: true });
  const client = await prisma.user.create({
    data: { email: `client-${suffix}@example.test`, passwordHash: "x", firstName: "Client", lastName: "Fictif", status: "ACTIVE" },
  });
  const ids = [boss.id, admin.id, member.id, client.id];
  const secret = await prisma.userMfaSecret.create({
    data: { userId: member.id, ciphertext: Buffer.from("c"), iv: Buffer.from("i"), authTag: Buffer.from("t"), pending: false },
  });
  await prisma.mfaRecoveryCode.create({ data: { secretId: secret.id, codeHash: "h" } });
  await prisma.mfaChallenge.create({
    data: { userId: member.id, purpose: "workspace-login", callbackUrl: "/workspace", expiresAt: new Date(Date.now() + 60_000) },
  });
  const superAdmin = { id: boss.id, role: "SUPER_ADMIN" } as const;
  const refused = (code: string) => (error: { code?: string }) => error.code === code;
  try {
    // Refus : rôle, cible, demande vide, mot de passe faible.
    await assert.rejects(
      resetStaffAccess({ id: admin.id, role: "ADMIN" }, member.id, { resetMfa: true, temporaryPassword: null }, ctx, prisma),
      refused("FORBIDDEN_ROLE"),
    );
    for (const target of [boss.id, client.id]) {
      await assert.rejects(
        resetStaffAccess(superAdmin, target, { resetMfa: true, temporaryPassword: null }, ctx, prisma),
        refused("FORBIDDEN_TARGET"),
      );
    }
    await assert.rejects(
      resetStaffAccess(superAdmin, member.id, { resetMfa: false, temporaryPassword: null }, ctx, prisma),
      refused("INVALID_INPUT"),
    );
    await assert.rejects(
      resetStaffAccess(superAdmin, member.id, { resetMfa: true, temporaryPassword: "court" }, ctx, prisma),
      refused("INVALID_INPUT"),
    );
    let row = await prisma.user.findUniqueOrThrow({ where: { id: member.id } });
    assert.equal(row.mfaEnabled, true, "un refus ne change rien");
    assert.equal(row.sessionVersion, 0);

    await resetStaffAccess(superAdmin, member.id, { resetMfa: true, temporaryPassword: TEMPORARY }, ctx, prisma);
    row = await prisma.user.findUniqueOrThrow({ where: { id: member.id } });
    assert.equal(row.mfaEnabled, false);
    assert.equal(row.passwordChangeRequired, true);
    assert.equal(row.sessionVersion, 1);
    assert.equal(await verifyPassword(row.passwordHash, TEMPORARY), true);
    assert.equal(await prisma.userMfaSecret.count({ where: { userId: member.id } }), 0);
    assert.equal(await prisma.mfaRecoveryCode.count({ where: { secretId: secret.id } }), 0);
    assert.equal(await prisma.mfaChallenge.count({ where: { userId: member.id, revokedAt: null } }), 0);
    const entry = await prisma.auditLog.findFirstOrThrow({ where: { entityId: member.id, action: "STAFF_ACCESS_RESET" } });
    assert.equal(entry.actorId, boss.id);
    assert.deepEqual(entry.metadata, { email: member.email, mfa: true, password: true });
    assert.ok(!JSON.stringify(entry.metadata).includes(TEMPORARY), "jamais de mot de passe dans le journal");

    // MFA seule, sur un ADMIN technique : le mot de passe ne bouge pas.
    await resetStaffAccess(superAdmin, admin.id, { resetMfa: true, temporaryPassword: null }, ctx, prisma);
    const tech = await prisma.user.findUniqueOrThrow({ where: { id: admin.id } });
    assert.equal(tech.mfaEnabled, false);
    assert.equal(tech.passwordChangeRequired, false);
    assert.equal(tech.passwordHash, "x");
    assert.equal(tech.sessionVersion, 1);
  } finally {
    await prisma.auditLog.deleteMany({ where: { entityId: { in: ids } } });
    await prisma.user.deleteMany({ where: { id: { in: ids } } });
    await prisma.$disconnect();
  }
});
