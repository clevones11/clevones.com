import { Prisma, type PrismaClient } from "@prisma/client";
import { z } from "zod";

import { auditActions, writeAuditLog, type AuditAction } from "@/lib/admin/audit";
import { prisma } from "@/lib/db/prisma";
import { loadReportForActor } from "@/lib/workspace/access";
import { addDays, fromDay, isDay, periodBounds, today } from "@/lib/workspace/dates";
import { WorkspaceError } from "@/lib/workspace/errors";
import { MAX_METRIC_VALUE, MAX_TEXT } from "@/lib/workspace/limits";
import { can, type Permission, type StaffActor } from "@/lib/workspace/roles";
import {
  editableStatuses,
  isCommentable,
  isEditable,
  nextStatus,
  reportPeriods,
  transitionSources,
  type ReportTransition,
} from "@/lib/workspace/status";

/** Writes of the report life cycle. Audit entries hold identifiers and actions, never content. */

export type AuditContext = { ipAddress: string | null; userAgent: string | null };
type Actor = Pick<StaffActor, "id" | "staffRole">;
type Tx = Prisma.TransactionClient;

/** A forgotten report can be filed late, not rewritten from last year. */
const MAX_AGE_DAYS = 60;

const text = z.string().trim().max(MAX_TEXT);
export const reportContentSchema = z.object({ activities: text, results: text, blockers: text, nextSteps: text });
export type ReportContent = z.infer<typeof reportContentSchema>;
export type MetricValues = ReadonlyMap<string, number>;

export const periodSchema = z.enum(reportPeriods);

/** `metric.<id>` fields; a blank field means « not provided », not zero. */
export function parseMetricValues(entries: Iterable<[string, unknown]>, prefix = "metric."): Map<string, number> {
  const values = new Map<string, number>();
  for (const [name, raw] of entries) {
    if (!name.startsWith(prefix) || typeof raw !== "string" || raw.trim() === "") {
      continue;
    }
    const value = /^\d{1,7}$/.test(raw.trim()) ? Number(raw.trim()) : NaN;
    if (!(value <= MAX_METRIC_VALUE)) {
      throw new WorkspaceError("metric_value");
    }
    values.set(name.slice(prefix.length), value);
  }
  return values;
}

function assertPermission(actor: Actor, permission: Permission) {
  if (!can(actor, permission)) {
    throw new WorkspaceError("forbidden");
  }
}

function audit(tx: Tx, actor: Actor, action: AuditAction, reportId: string, ctx: AuditContext) {
  return writeAuditLog({ actorId: actor.id, action, entityType: "ActivityReport", entityId: reportId, ...ctx }, tx);
}

async function replaceMetrics(tx: Tx, reportId: string, values: MetricValues) {
  const ids = [...values.keys()];
  const usable = await tx.metricDefinition.count({
    // A metric deactivated after the first save stays editable on this report.
    where: { id: { in: ids }, OR: [{ active: true }, { values: { some: { reportId } } }] },
  });
  if (usable !== ids.length) {
    throw new WorkspaceError("invalid");
  }
  await tx.reportMetric.deleteMany({ where: { reportId } });
  await tx.reportMetric.createMany({ data: ids.map((metricId) => ({ reportId, metricId, value: values.get(metricId)! })) });
}

async function submitInTx(tx: Tx, actor: Actor, reportId: string, content: ReportContent, ctx: AuditContext) {
  if (!content.activities) {
    throw new WorkspaceError("activities");
  }
  const moved = await tx.activityReport.updateMany({
    where: { id: reportId, authorId: actor.id, status: { in: transitionSources("submit") } },
    data: { status: "SUBMITTED", submittedAt: new Date() },
  });
  if (moved.count !== 1) {
    throw new WorkspaceError("not_editable");
  }
  await audit(tx, actor, auditActions.REPORT_SUBMITTED, reportId, ctx);
}

type SaveInput = { content: ReportContent; metrics: MetricValues; submit: boolean };

export async function createReport(
  actor: Actor,
  input: SaveInput & { period: "DAILY" | "WEEKLY"; day: string },
  ctx: AuditContext,
  db: PrismaClient = prisma,
): Promise<string> {
  assertPermission(actor, "report.write");
  const now = today();
  if (!isDay(input.day) || input.day > now || input.day < addDays(now, -MAX_AGE_DAYS)) {
    throw new WorkspaceError("period");
  }
  const { start, end } = periodBounds(input.period, input.day);
  try {
    return await db.$transaction(async (tx) => {
      const { id } = await tx.activityReport.create({
        data: { authorId: actor.id, period: input.period, startDate: fromDay(start), endDate: fromDay(end), ...input.content },
        select: { id: true },
      });
      await replaceMetrics(tx, id, input.metrics);
      await audit(tx, actor, auditActions.REPORT_CREATED, id, ctx);
      if (input.submit) {
        await submitInTx(tx, actor, id, input.content, ctx);
      }
      return id;
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      throw new WorkspaceError("exists");
    }
    throw error;
  }
}

export async function updateReport(
  actor: Actor,
  reportId: string,
  input: SaveInput,
  ctx: AuditContext,
  db: PrismaClient = prisma,
): Promise<void> {
  const report = await loadReportForActor(actor, reportId, db);
  assertPermission(actor, "report.write");
  if (report.authorId !== actor.id || !isEditable(report.status)) {
    throw new WorkspaceError("not_editable");
  }
  await db.$transaction(async (tx) => {
    // The status is checked again by the write: two open tabs cannot bypass it.
    const updated = await tx.activityReport.updateMany({
      where: { id: reportId, authorId: actor.id, status: { in: editableStatuses } },
      data: input.content,
    });
    if (updated.count !== 1) {
      throw new WorkspaceError("not_editable");
    }
    await replaceMetrics(tx, reportId, input.metrics);
    await audit(tx, actor, auditActions.REPORT_UPDATED, reportId, ctx);
    if (input.submit) {
      await submitInTx(tx, actor, reportId, input.content, ctx);
    }
  });
}

const reviewActions = {
  comment: auditActions.REPORT_COMMENTED,
  requestChanges: auditActions.REPORT_CHANGES_REQUESTED,
  review: auditActions.REPORT_REVIEWED,
} as const;

export type ReviewAction = keyof typeof reviewActions;

export function isReviewAction(value: unknown): value is ReviewAction {
  return typeof value === "string" && Object.hasOwn(reviewActions, value);
}

/** Direction side: comment, send back (comment required) or approve. */
export async function reviewReport(
  actor: Actor,
  reportId: string,
  input: { action: ReviewAction; comment: string },
  ctx: AuditContext,
  db: PrismaClient = prisma,
): Promise<void> {
  const report = await loadReportForActor(actor, reportId, db);
  assertPermission(actor, "report.review");
  const body = input.comment.trim().slice(0, MAX_TEXT);
  if (!body && input.action !== "review") {
    throw new WorkspaceError("comment_required");
  }
  if (input.action === "comment" ? !isCommentable(report.status) : !nextStatus(report.status, input.action)) {
    throw new WorkspaceError("transition");
  }
  await db.$transaction(async (tx) => {
    if (input.action !== "comment") {
      const transition: ReportTransition = input.action;
      const moved = await tx.activityReport.updateMany({
        where: { id: reportId, status: { in: transitionSources(transition) } },
        data: {
          status: transition === "review" ? "REVIEWED" : "CHANGES_REQUESTED",
          ...(transition === "review" ? { reviewedAt: new Date(), reviewedById: actor.id } : {}),
        },
      });
      if (moved.count !== 1) {
        throw new WorkspaceError("transition");
      }
    }
    if (body) {
      await tx.reportComment.create({ data: { reportId, authorId: actor.id, body } });
    }
    await audit(tx, actor, reviewActions[input.action], reportId, ctx);
  });
}

