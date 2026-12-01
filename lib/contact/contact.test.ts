import assert from "node:assert/strict";
import { afterEach, test } from "node:test";

import { contactsToCsv, csvCell, parseContactFilters } from "@/lib/contact/admin";
import { contactUnavailableMessage, recordContactSubmission, toContactRecord } from "@/lib/contact/submit";
import { createFailingEmailProvider, createMemoryEmailProvider } from "@/lib/email/providers";
import type { EmailProvider } from "@/lib/email/types";
import { initiativeSubmissionSchema } from "@/lib/validation/initiative-submission";

process.env.AUTH_SECRET = "unit-test-auth-secret-with-at-least-32-chars";

const submission = initiativeSubmissionSchema.parse({
  intent: "product",
  locale: "fr",
  organizationName: "Org Secret",
  contactPerson: "Jean Secret",
  professionalEmail: "jean.secret@example.test",
  phone: "+243 000",
  product: "clevone-dms",
  need: "Un besoin suffisamment long.",
  privacyConsent: true,
});

type Row = ReturnType<typeof toContactRecord>;

function fakeDb(events: string[], rows: Row[] = [], fail = false) {
  return {
    contactSubmission: {
      create: async ({ data }: { data: Row }) => {
        if (fail) throw new Error("db down");
        events.push("db");
        rows.push(data);
        return { id: "c1" };
      },
    },
  } as unknown as Parameters<typeof recordContactSubmission>[2];
}

const realWarn = console.warn;
afterEach(() => {
  console.warn = realWarn;
});

test("the request is stored before any e-mail is attempted", async () => {
  const events: string[] = [];
  const memory = createMemoryEmailProvider();
  const provider: EmailProvider = {
    name: "spy",
    send: (message) => {
      events.push("email");
      return memory.send(message);
    },
  };
  const result = await recordContactSubmission(submission, "203.0.113.7", fakeDb(events), {
    provider,
    env: { NODE_ENV: "test", CONTACT_NOTIFICATION_TO: "inbox@example.test" },
  });
  assert.deepEqual(events, ["db", "email"]);
  assert.deepEqual(result, { id: "c1", notified: true });
  assert.equal(memory.outbox[0]!.to[0]!.email, "inbox@example.test");
  assert.equal(memory.outbox[0]!.replyTo, "jean.secret@example.test");
  assert.equal(memory.outbox[0]!.idempotencyKey, "contact-c1");
});

test("a failing or throwing provider keeps the request and logs no personal data", async () => {
  const logs: string[] = [];
  console.warn = (...args: unknown[]) => void logs.push(args.join(" "));
  const throwing: EmailProvider = {
    name: "throwing",
    send: async () => {
      throw new Error("jean.secret@example.test refused");
    },
  };
  for (const provider of [createFailingEmailProvider(99), throwing]) {
    const rows: Row[] = [];
    const result = await recordContactSubmission(submission, "203.0.113.7", fakeDb([], rows), { provider });
    assert.deepEqual(result, { id: "c1", notified: false });
    assert.equal(rows.length, 1);
  }
  assert.equal(logs.length, 2);
  assert.doesNotMatch(logs.join(" "), /secret|203\.0\.113/i);
});

test("a database failure is never hidden and no e-mail is sent", async () => {
  const memory = createMemoryEmailProvider();
  await assert.rejects(
    recordContactSubmission(submission, "unknown", fakeDb([], [], true), { provider: memory }),
    /db down/,
  );
  assert.equal(memory.outbox.length, 0);
  assert.match(contactUnavailableMessage("fr"), /PAS été enregistrée.*\+243 828 320 130/);
  assert.match(contactUnavailableMessage("en"), /NOT recorded.*\+243 828 320 130/);
});

test("only a keyed fingerprint of the IP is stored", () => {
  const record = toContactRecord(submission, "203.0.113.7");
  assert.ok(record.ipHash);
  assert.doesNotMatch(JSON.stringify(record), /203\.0\.113/);
  assert.equal(record.ipHash, toContactRecord(submission, "203.0.113.7").ipHash);
  assert.notEqual(record.ipHash, toContactRecord(submission, "203.0.113.8").ipHash);
  assert.equal(toContactRecord(submission, "unknown").ipHash, null);
  assert.deepEqual(Object.keys(record.details).sort(), ["estimatedUsers", "location", "need", "privacyConsent", "product"]);
});

test("stored fields are bounded and the locale falls back to French", () => {
  const governance = {
    intent: "collaboration",
    organizationName: "O",
    legalStatus: "SARL",
    country: "CD",
    contactPerson: "P",
    professionalEmail: "p@example.test",
    actorType: "institution",
    initiativeTitle: "T",
    initiativeStage: "concept",
    shortDescription: "d".repeat(60),
    territoryConcerned: "Tshopo",
    complianceStatus: "ok",
    expectedCollaborationType: "x",
    complianceConfirmation: true,
  };
  assert.equal(initiativeSubmissionSchema.parse({ ...governance, locale: "de" }).locale, "fr");
  assert.equal(initiativeSubmissionSchema.parse({ ...governance, locale: "en" }).locale, "en");
  for (const [field, length] of [["shortDescription", 5001], ["organizationName", 301], ["availableDocumentation", 5001], ["phone", 41], ["website", 301]] as const) {
    assert.equal(initiativeSubmissionSchema.safeParse({ ...governance, [field]: "x".repeat(length) }).success, false, field);
  }
});

test("filters ignore unknown values and CSV neutralises formulas", () => {
  assert.deepEqual(parseContactFilters({ intent: "product", status: "NEW" }), { intent: "product", status: "NEW" });
  assert.deepEqual(parseContactFilters({ intent: ["x"], status: "DROP" }), { intent: undefined, status: undefined });
  for (const value of ["=1+1", "+1", "-1", "@SUM(A1)", " =1", "\t=1", "\r=1"]) {
    assert.ok(csvCell(value).startsWith(`"'`), value);
  }
  assert.equal(csvCell('a"b'), '"a""b"');
  const csv = contactsToCsv([
    { id: "1", createdAt: new Date(0), updatedAt: new Date(0), status: "NEW", intent: "product", locale: "fr", organizationName: "=HYPERLINK()", contactPerson: "A\nB", professionalEmail: "a@b.test", phone: null, details: { need: "x" }, ipHash: "h" },
  ]);
  assert.match(csv, /"'=HYPERLINK\(\)"/);
  assert.doesNotMatch(csv, /"h"/);
});
