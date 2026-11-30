import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";

import { PrismaClient } from "@prisma/client";

import { resolveMfaTestDatabaseUrl } from "@/lib/auth/integration/mfa-test-database-url";
import { revokeAllSessions } from "@/lib/auth/revoke-sessions";
import { ACCOUNT_LOCKOUT, getAccountLock, registerAccountFailure } from "@/lib/security/rate-limit";
import { createPrismaRateLimitStore } from "@/lib/security/rate-limit-store";

const url = resolveMfaTestDatabaseUrl();

test("PostgreSQL rate limits are atomic, windowed and lock accounts", { skip: !url }, async () => {
  process.env.AUTH_SECRET ??= "unit-test-auth-secret-with-at-least-32-chars";
  const prisma = new PrismaClient({ datasources: { db: { url: url! } } });
  const store = createPrismaRateLimitStore(prisma);
  const scope = `test-${randomUUID()}`;
  const email = `${randomUUID()}@example.test`;
  try {
    const now = new Date();
    const states = await Promise.all(
      Array.from({ length: 20 }, () => store.hit(scope, "k", 60_000, now)),
    );
    assert.deepEqual(
      states.map((state) => state.count).sort((a, b) => a - b),
      Array.from({ length: 20 }, (_, index) => index + 1),
    );
    const later = new Date(now.getTime() + 60_001);
    assert.equal((await store.hit(scope, "k", 60_000, later)).count, 1);

    for (let i = 0; i < ACCOUNT_LOCKOUT.threshold; i += 1) {
      await registerAccountFailure(store, email, now);
    }
    const lock = await getAccountLock(store, email, now);
    assert.equal(lock.locked, true);
    assert.equal(lock.lockedUntil!.getTime(), now.getTime() + ACCOUNT_LOCKOUT.baseLockMs);
    const rows = await prisma.rateLimitBucket.findMany({ where: { scope: ACCOUNT_LOCKOUT.scope } });
    assert.ok(rows.every((row) => !row.keyHash.includes("@")));

    const user = await prisma.user.create({
      data: { email, passwordHash: "x", firstName: "T", lastName: "T" },
    });
    assert.equal(user.sessionVersion, 0);
    await revokeAllSessions(prisma, user.id);
    const after = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    assert.equal(after.sessionVersion, 1);
    await prisma.user.delete({ where: { id: user.id } });
  } finally {
    await prisma.rateLimitBucket.deleteMany({ where: { scope: { in: [scope, ACCOUNT_LOCKOUT.scope] } } });
    await prisma.$disconnect();
  }
});
