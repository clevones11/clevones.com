import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";

import { PrismaClient } from "@prisma/client";

import { resolveMfaTestDatabaseUrl } from "@/lib/auth/integration/mfa-test-database-url";
import { recordContactSubmission } from "@/lib/contact/submit";
import { createFailingEmailProvider } from "@/lib/email/providers";
import { initiativeSubmissionSchema } from "@/lib/validation/initiative-submission";

const url = resolveMfaTestDatabaseUrl();

test("a contact request survives a failed e-mail in PostgreSQL", { skip: !url }, async () => {
  process.env.AUTH_SECRET ??= "unit-test-auth-secret-with-at-least-32-chars";
  const prisma = new PrismaClient({ datasources: { db: { url: url! } } });
  const organizationName = `Org ${randomUUID()}`;
  try {
    const result = await recordContactSubmission(
      initiativeSubmissionSchema.parse({
        intent: "product",
        organizationName,
        contactPerson: "P",
        professionalEmail: "p@example.test",
        product: "clevone-dms",
        need: "Un besoin suffisamment long.",
        privacyConsent: true,
      }),
      "203.0.113.9",
      prisma,
      { provider: createFailingEmailProvider(99) },
    );
    assert.equal(result.notified, false);
    const row = await prisma.contactSubmission.findUniqueOrThrow({ where: { id: result.id } });
    assert.equal(row.status, "NEW");
    assert.equal(row.organizationName, organizationName);
    assert.doesNotMatch(JSON.stringify(row), /203\.0\.113/);
  } finally {
    await prisma.contactSubmission.deleteMany({ where: { organizationName } });
    await prisma.$disconnect();
  }
});
