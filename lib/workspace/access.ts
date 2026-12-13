import type { Prisma, PrismaClient } from "@prisma/client";

import { can, type StaffActor } from "@/lib/workspace/roles";

/**
 * The only door to the content of `ActivityReport`. Every read of reports, of
 * their figures or of their comments is in this file and starts from
 * `reportScope`; `access.test.ts` fails if another file reads them.
 */
export type WorkspaceDb = PrismaClient | Prisma.TransactionClient;

type ScopeActor = Pick<StaffActor, "id" | "staffRole">;

/** A manager sees every report, a member only their own. */
export function reportScope(actor: ScopeActor): Prisma.ActivityReportWhereInput {
  return can(actor, "report.readAll") ? {} : { authorId: actor.id };
}

export class ReportAccessError extends Error {
  constructor(readonly status: 403 | 404) {
    super(status === 403 ? "report_forbidden" : "report_not_found");
    this.name = "ReportAccessError";
  }
}

const reportInclude = {
  author: { select: { id: true, firstName: true, lastName: true } },
  metrics: { include: { metric: true }, orderBy: { metric: { sortOrder: "asc" } } },
  comments: {
    include: { author: { select: { firstName: true, lastName: true } } },
    orderBy: { createdAt: "asc" },
  },
} satisfies Prisma.ActivityReportInclude;

export type ReportDetail = Prisma.ActivityReportGetPayload<{ include: typeof reportInclude }>;

/**
 * Throws 403 for a member on any report that is not theirs, existing or not:
 * the answer never reveals which identifiers exist.
 */
export async function loadReportForActor(
  actor: ScopeActor,
  reportId: string,
  db: WorkspaceDb,
): Promise<ReportDetail> {
  const report = await db.activityReport.findFirst({
    where: { AND: [{ id: reportId }, reportScope(actor)] },
    include: reportInclude,
  });
  if (!report) {
    throw new ReportAccessError(can(actor, "report.readAll") ? 404 : 403);
  }
  return report;
}

export type ReportFilters = {
  authorId?: string;
  period?: "DAILY" | "WEEKLY";
  status?: "DRAFT" | "SUBMITTED" | "CHANGES_REQUESTED" | "REVIEWED";
  from?: Date;
  to?: Date;
};

/** Filters only narrow the scope: they are always combined with AND. */
export function reportWhere(actor: ScopeActor, filters: ReportFilters = {}): Prisma.ActivityReportWhereInput {
  return {
    AND: [
      reportScope(actor),
      {
        ...(filters.authorId ? { authorId: filters.authorId } : {}),
        ...(filters.period ? { period: filters.period } : {}),
        ...(filters.status ? { status: filters.status } : {}),
        // A report matches when its days overlap the requested range.
        ...(filters.to ? { startDate: { lte: filters.to } } : {}),
        ...(filters.from ? { endDate: { gte: filters.from } } : {}),
      },
    ],
  };
}

const listSelect = {
  id: true,
  period: true,
  startDate: true,
  endDate: true,
  status: true,
  submittedAt: true,
  author: { select: { firstName: true, lastName: true } },
} satisfies Prisma.ActivityReportSelect;

export type ReportListItem = Prisma.ActivityReportGetPayload<{ select: typeof listSelect }>;

const newestFirst = [{ startDate: "desc" }, { createdAt: "desc" }] satisfies Prisma.ActivityReportOrderByWithRelationInput[];

/** List without the texts. Asks for one more row to know if a page follows. */
export async function listReports(
  actor: ScopeActor,
  filters: ReportFilters,
  page: { skip?: number; take: number },
  db: WorkspaceDb,
): Promise<{ rows: ReportListItem[]; hasMore: boolean }> {
  const rows = await db.activityReport.findMany({
    where: reportWhere(actor, filters),
    select: listSelect,
    orderBy: newestFirst,
    skip: page.skip ?? 0,
    take: page.take + 1,
  });
  return { rows: rows.slice(0, page.take), hasMore: rows.length > page.take };
}

/** The actor's own report for a period, whatever their role. */
export function findOwnReport(
  actor: ScopeActor,
  key: { period: "DAILY" | "WEEKLY"; startDate: Date },
  db: WorkspaceDb,
) {
  return db.activityReport.findFirst({
    where: { AND: [reportScope(actor), { authorId: actor.id, ...key }] },
    select: { id: true, status: true },
  });
}

/** Full rows for the export, oldest first. */
export function readReportsForExport(actor: ScopeActor, filters: ReportFilters, take: number, db: WorkspaceDb) {
  return db.activityReport.findMany({
    where: reportWhere(actor, filters),
    include: reportInclude,
    orderBy: [{ startDate: "asc" }, { createdAt: "asc" }],
    take,
  });
}

/** Status and figures of one week, without the texts. */
export function readWeekFigures(actor: ScopeActor, from: Date, to: Date, db: WorkspaceDb) {
  return db.activityReport.findMany({
    where: { AND: [reportScope(actor), { startDate: { gte: from, lte: to } }] },
    select: {
      authorId: true,
      period: true,
      startDate: true,
      status: true,
      metrics: { select: { metricId: true, value: true } },
    },
  });
}
