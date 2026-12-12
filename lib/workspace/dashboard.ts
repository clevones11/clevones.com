import { WORKING_DAYS, addDays } from "@/lib/workspace/dates";
import { countedStatuses, type ReportPeriod, type ReportStatus } from "@/lib/workspace/status";

export type DashboardReport = {
  authorId: string;
  period: ReportPeriod;
  /** `YYYY-MM-DD` */
  startDate: string;
  status: ReportStatus;
  metrics: readonly { metricId: string; value: number }[];
};
export type DashboardTarget = { metricId: string; memberId: string | null; value: number };

export type MemberState = "SENT" | "PARTIAL" | "CHANGES_REQUESTED" | "MISSING";

export type Cell = { value: number; target: number | null };

export type WeeklyDashboard = {
  members: {
    id: string;
    state: MemberState;
    /** Working days covered by a daily report (Monday to Friday). */
    days: number;
    cells: Record<string, Cell>;
  }[];
  team: Record<string, Cell>;
  /** Members whose week is not fully reported. */
  missing: string[];
};

/**
 * Week totals per metric and member.
 *
 * A figure given in the weekly report is the week's total and replaces the
 * daily figures of the same metric; otherwise daily figures are added up.
 * The same work is therefore never counted twice. Drafts and reports sent
 * back for correction do not count.
 *
 * A week is complete with a weekly report, or five daily reports.
 */
export function buildWeeklyDashboard(input: {
  weekStart: string;
  memberIds: readonly string[];
  metricIds: readonly string[];
  reports: readonly DashboardReport[];
  targets: readonly DashboardTarget[];
}): WeeklyDashboard {
  const { metricIds, targets } = input;
  const target = (metricId: string, memberId: string | null) =>
    targets.find((item) => item.metricId === metricId && item.memberId === memberId)?.value ?? null;
  const lastWorkingDay = addDays(input.weekStart, WORKING_DAYS - 1);

  const members = input.memberIds.map((id) => {
    const own = input.reports.filter((report) => report.authorId === id);
    const sent = own.filter((report) => countedStatuses.includes(report.status));
    const weekly = sent.find((report) => report.period === "WEEKLY");
    const daily = sent.filter((report) => report.period === "DAILY");
    const days = new Set(daily.map((report) => report.startDate).filter((day) => day <= lastWorkingDay)).size;

    const cells: Record<string, Cell> = {};
    for (const metricId of metricIds) {
      const recap = weekly?.metrics.find((item) => item.metricId === metricId);
      const value = recap
        ? recap.value
        : daily
            .flatMap((report) => report.metrics)
            .filter((item) => item.metricId === metricId)
            .reduce((sum, item) => sum + item.value, 0);
      cells[metricId] = { value, target: target(metricId, id) };
    }

    const state: MemberState =
      weekly || days >= WORKING_DAYS
        ? "SENT"
        : own.some((report) => report.status === "CHANGES_REQUESTED")
          ? "CHANGES_REQUESTED"
          : daily.length > 0
            ? "PARTIAL"
            : "MISSING";
    return { id, state, days, cells };
  });

  const team: Record<string, Cell> = {};
  for (const metricId of metricIds) {
    const personal = members.map((member) => member.cells[metricId]!.target).filter((value) => value !== null);
    team[metricId] = {
      value: members.reduce((sum, member) => sum + member.cells[metricId]!.value, 0),
      // An explicit team target wins; otherwise the personal ones are added up.
      target: target(metricId, null) ?? (personal.length > 0 ? personal.reduce((sum, value) => sum + value, 0) : null),
    };
  }

  return { members, team, missing: members.filter((member) => member.state !== "SENT").map((member) => member.id) };
}

/** Whole percentage of a target; null without a positive target. */
export function progress(cell: Cell): number | null {
  return cell.target && cell.target > 0 ? Math.round((cell.value / cell.target) * 100) : null;
}
