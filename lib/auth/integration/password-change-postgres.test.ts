// T105 : compte créé par un administrateur, changement obligatoire, en PostgreSQL.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";

import { PrismaClient } from "@prisma/client";

import { resolveMfaTestDatabaseUrl } from "@/lib/auth/integration/mfa-test-database-url";
import { verifyPassword } from "@/lib/auth/password";
import { changeOwnPassword } from "@/lib/auth/password-change";

const url = resolveMfaTestDatabaseUrl();
const ctx = { ipAddress: null, userAgent: null };
const INITIAL = "Mot-de-passe-Initial-2026";
const CHOSEN = "Phrase-Choisie-Par-Moi-77";

test("changement obligatoire : indicateur, vérifications, révocation et audit", { skip: !url }, async () => {
  const prisma = new PrismaClient({ datasources: { db: { url: url! } } });
  // createManagedUser utilise le client applicatif : la même écriture est faite ici sur la base de test.
  const { accountFieldsFor } = await import("@/lib/auth/managed-users");
  const { hashPassword } = await import("@/lib/auth/password");
  const user = await prisma.user.create({
    data: {
      email: `t105-${randomUUID()}@example.test`,
      passwordHash: await hashPassword(INITIAL),
      firstName: "Equipe",
      lastName: "Fictive",
      ...accountFieldsFor("STAFF_MEMBER"),
      status: "ACTIVE",
      passwordChangeRequired: true,
    },
  });
  const audit = (action: string) => prisma.auditLog.count({ where: { entityId: user.id, action } });
  try {
    const wrong = await changeOwnPassword(user.id, { currentPassword: "faux", newPassword: CHOSEN, confirmPassword: CHOSEN }, "workspace", ctx, prisma);
    assert.deepEqual(wrong, { ok: false, reason: "current", messages: ["Mot de passe actuel incorrect."] });
    assert.equal(await audit("PASSWORD_CHANGE_FAILED"), 1);

    const weak = await changeOwnPassword(user.id, { currentPassword: INITIAL, newPassword: "court", confirmPassword: "court" }, "workspace", ctx, prisma);
    assert.equal(weak.ok, false);

    let row = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    assert.equal(row.passwordChangeRequired, true, "toujours exigé après des échecs");
    assert.equal(row.sessionVersion, 0);
    assert.equal(await verifyPassword(row.passwordHash, INITIAL), true);

    const ok = await changeOwnPassword(user.id, { currentPassword: INITIAL, newPassword: CHOSEN, confirmPassword: CHOSEN }, "workspace", ctx, prisma);
    assert.deepEqual(ok, { ok: true });
    row = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    assert.equal(row.passwordChangeRequired, false);
    assert.equal(row.sessionVersion, 1, "les autres sessions sont révoquées");
    assert.equal(await verifyPassword(row.passwordHash, CHOSEN), true);
    assert.equal(await verifyPassword(row.passwordHash, INITIAL), false);
    const changed = await prisma.auditLog.findFirstOrThrow({ where: { entityId: user.id, action: "PASSWORD_CHANGED" } });
    assert.deepEqual(changed.metadata, { surface: "workspace", required: true });
    assert.equal(changed.actorId, user.id);
    assert.ok(!JSON.stringify(changed.metadata).includes(CHOSEN), "jamais de mot de passe dans le journal");
  } finally {
    await prisma.auditLog.deleteMany({ where: { entityId: user.id } });
    await prisma.user.delete({ where: { id: user.id } });
    await prisma.$disconnect();
  }
});

test("createManagedUser exige le changement ; un compte existant ne l'exige pas", { skip: !url }, async () => {
  const prisma = new PrismaClient({ datasources: { db: { url: url! } } });
  try {
    const column = await prisma.$queryRaw<Array<{ column_default: string; is_nullable: string }>>`
      SELECT column_default, is_nullable FROM information_schema.columns
      WHERE table_name = 'User' AND column_name = 'passwordChangeRequired'`;
    assert.deepEqual(column, [{ column_default: "false", is_nullable: "NO" }], "colonne additive, false par défaut");

    // createManagedUser écrit avec le client applicatif (DATABASE_URL) : en CI, c'est la base de test.
    if (process.env.DATABASE_URL?.trim() !== url) {
      return;
    }
    const { createManagedUser } = await import("@/lib/auth/managed-users");
    for (const role of ["USER", "ADMIN", "STAFF_MEMBER", "STAFF_MANAGER"] as const) {
      const created = await createManagedUser("SUPER_ADMIN", {
        email: `t105-${role.toLowerCase()}-${randomUUID()}@example.test`,
        firstName: "Compte",
        lastName: "Fictif",
        password: INITIAL,
        role,
      });
      const row = await prisma.user.findUniqueOrThrow({ where: { id: created.id } });
      assert.equal(row.passwordChangeRequired, true, role);
      await prisma.user.delete({ where: { id: created.id } });
    }
  } finally {
    await prisma.$disconnect();
  }
});
