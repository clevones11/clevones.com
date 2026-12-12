import { Prisma, type PrismaClient } from "@prisma/client";
import { z } from "zod";

import { auditActions, writeAuditLog } from "@/lib/admin/audit";
import { prisma } from "@/lib/db/prisma";
import { fromDay, isDay, weekStart } from "@/lib/workspace/dates";
import { WorkspaceError } from "@/lib/workspace/errors";
import type { AuditContext, MetricValues } from "@/lib/workspace/reports";
import { can, type StaffActor } from "@/lib/workspace/roles";

type Actor = Pick<StaffActor, "id" | "staffRole">;

/** `WeeklyTarget.scopeKey` of a target set for the whole team. */
export const TEAM_SCOPE = "TEAM";

function assertManager(actor: Actor) {
  if (!can(actor, "settings.manage")) {
    throw new WorkspaceError("forbidden");
  }
}

export function listMetrics(db: PrismaClient = prisma, options: { activeOnly?: boolean } = {}) {
  return db.metricDefinition.findMany({
    where: options.activeOnly ? { active: true } : {},
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
  });
}

/** Every member account, for filters and targets. Former members stay filterable. */
export function listMembers(db: PrismaClient = prisma) {
  return db.user.findMany({
    where: { accountType: "STAFF", OR: [{ staffRole: "STAFF_MEMBER" }, { activityReports: { some: {} } }] },
    select: { id: true, firstName: true, lastName: true, status: true, staffRole: true, createdAt: true },
    orderBy: [{ firstName: "asc" }, { lastName: "asc" }],
  });
}

const metricSchema = z.object({
  labelFr: z.string().trim().min(1).max(80),
  labelEn: z.string().trim().min(1).max(80),
  unit: z.string().trim().max(20),
  active: z.boolean(),
});

export function metricCode(label: string): string {
  return label
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 60);
}

/** Creates (no `id`) or updates a metric. The code never changes once created. */
export async function saveMetric(
  actor: Actor,
  input: { id?: string; labelFr: string; labelEn: string; unit: string; active: boolean },
  ctx: AuditContext,
  db: PrismaClient = prisma,
): Promise<void> {
  assertManager(actor);
  const parsed = metricSchema.safeParse(input);
  const code = parsed.success ? metricCode(parsed.data.labelFr) : "";
  if (!parsed.success || !code) {
    throw new WorkspaceError("label");
  }
  try {
    await db.$transaction(async (tx) => {
      let entityId = input.id;
      if (entityId) {
        await tx.metricDefinition.update({ where: { id: entityId }, data: parsed.data });
      } else {
        const last = await tx.metricDefinition.aggregate({ _max: { sortOrder: true } });
        const created = await tx.metricDefinition.create({
          data: { ...parsed.data, code, sortOrder: (last._max.sortOrder ?? 0) + 10 },
        });
        entityId = created.id;
      }
      await writeAuditLog(
        { actorId: actor.id, action: auditActions.METRIC_SAVED, entityType: "MetricDefinition", entityId, ...ctx },
        tx,
      );
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === "P2002") throw new WorkspaceError("metric_exists");
      if (error.code === "P2025") throw new WorkspaceError("invalid");
    }
    throw error;
  }
}

export function listTargets(week: string, db: PrismaClient = prisma) {
  return db.weeklyTarget.findMany({
    where: { weekStart: fromDay(week) },
    select: { metricId: true, memberId: true, scopeKey: true, value: true },
  });
}

/** Replaces the targets of one scope for one week; a blank field removes the target. */
export async function saveTargets(
  actor: Actor,
  input: { day: string; scope: string; values: MetricValues },
  ctx: AuditContext,
  db: PrismaClient = prisma,
): Promise<void> {
  assertManager(actor);
  if (!isDay(input.day)) {
    throw new WorkspaceError("invalid");
  }
  const week = fromDay(weekStart(input.day));
  const memberId = input.scope === TEAM_SCOPE ? null : input.scope;
  await db.$transaction(async (tx) => {
    if (memberId && (await tx.user.count({ where: { id: memberId, accountType: "STAFF", staffRole: "STAFF_MEMBER" } })) !== 1) {
      throw new WorkspaceError("invalid");
    }
    const metrics = await tx.metricDefinition.findMany({ where: { active: true }, select: { id: true } });
    const ids = metrics.map((metric) => metric.id);
    if ([...input.values.keys()].some((id) => !ids.includes(id))) {
      throw new WorkspaceError("invalid");
    }
    // Targets of deactivated metrics are kept: they are not on the form.
    await tx.weeklyTarget.deleteMany({ where: { weekStart: week, scopeKey: input.scope, metricId: { in: ids } } });
    await tx.weeklyTarget.createMany({
      data: [...input.values].map(([metricId, value]) => ({ metricId, weekStart: week, scopeKey: input.scope, memberId, value })),
    });
    await writeAuditLog(
      {
        actorId: actor.id,
        action: auditActions.WEEKLY_TARGETS_SAVED,
        entityType: "WeeklyTarget",
        entityId: memberId ?? TEAM_SCOPE,
        metadata: { week: weekStart(input.day) },
        ...ctx,
      },
      tx,
    );
  });
}
