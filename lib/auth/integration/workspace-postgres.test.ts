import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";

import { PrismaClient } from "@prisma/client";

import { resolveMfaTestDatabaseUrl } from "@/lib/auth/integration/mfa-test-database-url";
import { loadReportForActor } from "@/lib/workspace/access";
import { today } from "@/lib/workspace/dates";
import type { WorkspaceError } from "@/lib/workspace/errors";
import { createReport, reviewReport, updateReport } from "@/lib/workspace/reports";
import { saveTargets } from "@/lib/workspace/settings";
import { loadWeek } from "@/lib/workspace/week";

const url = resolveMfaTestDatabaseUrl();
const ctx = { ipAddress: null, userAgent: null };
const SECRET_TEXT = "contenu-confidentiel-du-rapport";
const content = { activities: SECRET_TEXT, results: "", blockers: "", nextSteps: "" };
const code = (expected: string) => (error: WorkspaceError) => error.code === expected;

test("report life cycle, isolation and audit in PostgreSQL", { skip: !url }, async () => {
  const prisma = new PrismaClient({ datasources: { db: { url: url! } } });
  const suffix = randomUUID();
  const create = (name: string, staffRole: "STAFF_MEMBER" | "STAFF_MANAGER") =>
    prisma.user.create({
      data: {
        email: `${name}-${suffix}@example.test`,
        passwordHash: "x",
        firstName: name,
        lastName: "Test",
        status: "ACTIVE",
        accountType: "STAFF",
        staffRole,
      },
    });
  const [ana, ben, chief] = [
    await create("ana", "STAFF_MEMBER"),
    await create("ben", "STAFF_MEMBER"),
    await create("chief", "STAFF_MANAGER"),
  ];
  const member = { id: ana.id, staffRole: "STAFF_MEMBER" } as const;
  const other = { id: ben.id, staffRole: "STAFF_MEMBER" } as const;
  const manager = { id: chief.id, staffRole: "STAFF_MANAGER" } as const;
  try {
    const metric = await prisma.metricDefinition.findUniqueOrThrow({ where: { code: "prospects_contacted" } });
    const input = { period: "WEEKLY", day: today(), content, metrics: new Map([[metric.id, 4]]), submit: false } as const;
    const id = await createReport(member, input, ctx, prisma);
    await assert.rejects(createReport(member, input, ctx, prisma), code("exists"));
    await assert.rejects(createReport(manager, input, ctx, prisma), code("forbidden"));
    await assert.rejects(createReport(member, { ...input, day: "2020-01-01" }, ctx, prisma), code("period"));

    // Isolation: another member can neither read, edit nor review.
    for (const attempt of [
      () => loadReportForActor(other, id, prisma),
      () => updateReport(other, id, { content, metrics: new Map(), submit: false }, ctx, prisma),
      () => reviewReport(other, id, { action: "review", comment: "" }, ctx, prisma),
    ]) {
      await assert.rejects(attempt, { name: "ReportAccessError", status: 403 });
    }
    await assert.rejects(reviewReport(member, id, { action: "review", comment: "" }, ctx, prisma), code("forbidden"));
    // Not yet sent: nothing to review.
    await assert.rejects(reviewReport(manager, id, { action: "review", comment: "" }, ctx, prisma), code("transition"));

    const empty = { content: { ...content, activities: "" }, metrics: new Map(), submit: true };
    await assert.rejects(updateReport(member, id, empty, ctx, prisma), code("activities"));
    // The refused submission was rolled back entirely.
    assert.equal((await loadReportForActor(member, id, prisma)).activities, SECRET_TEXT);

    const values = { content, metrics: new Map([[metric.id, 6]]), submit: true };
    await updateReport(member, id, values, ctx, prisma);
    await assert.rejects(updateReport(member, id, values, ctx, prisma), code("not_editable"));

    const weekOf = async () => {
      const { dashboard } = await loadWeek(manager, today(), prisma);
      return dashboard.members.find((item) => item.id === ana.id)!;
    };
    await saveTargets(manager, { day: today(), scope: ana.id, values: new Map([[metric.id, 12]]) }, ctx, prisma);
    assert.deepEqual((await weekOf()).cells[metric.id], { value: 6, target: 12 });
    await assert.rejects(loadWeek(member, today(), prisma), code("forbidden"));
    await assert.rejects(saveTargets(member, { day: today(), scope: ana.id, values: new Map() }, ctx, prisma), code("forbidden"));

    await assert.rejects(reviewReport(manager, id, { action: "requestChanges", comment: " " }, ctx, prisma), code("comment_required"));
    await reviewReport(manager, id, { action: "requestChanges", comment: "Précisez les résultats." }, ctx, prisma);
    assert.deepEqual([(await weekOf()).state, (await weekOf()).cells[metric.id]!.value], ["CHANGES_REQUESTED", 0]);
    await updateReport(member, id, values, ctx, prisma);

    // Two simultaneous decisions: exactly one wins.
    const decisions = await Promise.allSettled([
      reviewReport(manager, id, { action: "review", comment: "" }, ctx, prisma),
      reviewReport(manager, id, { action: "requestChanges", comment: "Encore." }, ctx, prisma),
    ]);
    assert.equal(decisions.filter((item) => item.status === "fulfilled").length, 1);

    const audit = await prisma.auditLog.findMany({ where: { entityId: id }, orderBy: { createdAt: "asc" } });
    assert.deepEqual(audit.slice(0, 4).map((row) => row.action), ["REPORT_CREATED", "REPORT_UPDATED", "REPORT_SUBMITTED", "REPORT_CHANGES_REQUESTED"]);
    assert.doesNotMatch(JSON.stringify(audit), new RegExp(`${SECRET_TEXT}|Précisez`));

    // Database guard: a client account can never hold a team role.
    await assert.rejects(prisma.user.update({ where: { id: ben.id }, data: { accountType: "EXTERNAL" } }));
  } finally {
    const ids = [ana.id, ben.id, chief.id];
    await prisma.activityReport.deleteMany({ where: { authorId: { in: ids } } });
    await prisma.weeklyTarget.deleteMany({ where: { memberId: { in: ids } } });
    await prisma.auditLog.deleteMany({ where: { actorId: { in: ids } } });
    await prisma.user.deleteMany({ where: { id: { in: ids } } });
    await prisma.$disconnect();
  }
});
