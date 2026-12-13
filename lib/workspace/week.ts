import type { PrismaClient } from "@prisma/client";

import { prisma } from "@/lib/db/prisma";
import { readWeekFigures } from "@/lib/workspace/access";
import { buildWeeklyDashboard } from "@/lib/workspace/dashboard";
import { fromDay, toDay, weekEnd, weekStart } from "@/lib/workspace/dates";
import { WorkspaceError } from "@/lib/workspace/errors";
import { can, type StaffActor } from "@/lib/workspace/roles";
import { listMembers, listMetrics, listTargets } from "@/lib/workspace/settings";

/** Everything the weekly dashboard shows, for the week containing `day`. */
export async function loadWeek(actor: Pick<StaffActor, "id" | "staffRole">, day: string, db: PrismaClient = prisma) {
  if (!can(actor, "dashboard.read")) {
    throw new WorkspaceError("forbidden");
  }
  const start = weekStart(day);
  const end = weekEnd(day);
  const [reports, allMembers, allMetrics, targets] = await Promise.all([
    readWeekFigures(actor, fromDay(start), fromDay(end), db),
    listMembers(db),
    listMetrics(db),
    listTargets(start, db),
  ]);
  const reported = new Set(reports.map((report) => report.authorId));
  // Expected that week: active members already registered. Others only if they reported.
  const members = allMembers.filter(
    (member) =>
      reported.has(member.id) ||
      (member.status === "ACTIVE" && member.staffRole === "STAFF_MEMBER" && toDay(member.createdAt) <= end),
  );
  const used = new Set([
    ...reports.flatMap((report) => report.metrics.map((item) => item.metricId)),
    ...targets.map((target) => target.metricId),
  ]);
  const metrics = allMetrics.filter((metric) => metric.active || used.has(metric.id));
  const dashboard = buildWeeklyDashboard({
    weekStart: start,
    memberIds: members.map((member) => member.id),
    metricIds: metrics.map((metric) => metric.id),
    reports: reports.map((report) => ({ ...report, startDate: toDay(report.startDate) })),
    targets,
  });
  return { start, end, members, metrics, dashboard };
}
