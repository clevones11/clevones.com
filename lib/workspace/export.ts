import { csvCell } from "@/lib/contact/admin";
import type { ReportDetail } from "@/lib/workspace/access";
import { toDay } from "@/lib/workspace/dates";

export const exportKinds = ["reports", "metrics"] as const;
export type ExportKind = (typeof exportKinds)[number];
/** Refused above this size: never a silently truncated file. */
export const MAX_EXPORT_REPORTS = 5000;

const BOM = "﻿";
const toCsv = (rows: unknown[][]) => `${BOM}${rows.map((row) => row.map(csvCell).join(",")).join("\r\n")}\r\n`;

const identity = (report: ReportDetail) => [
  report.id,
  `${report.author.firstName} ${report.author.lastName}`,
  report.period,
  toDay(report.startDate),
  toDay(report.endDate),
  report.status,
];
const identityHeader = ["rapport", "auteur", "type", "debut", "fin", "statut"];

export function reportsToCsv(reports: readonly ReportDetail[]): string {
  return toCsv([
    [...identityHeader, "cree_le", "envoye_le", "valide_le", "activites", "resultats", "blocages", "prochaines_etapes"],
    ...reports.map((report) => [
      ...identity(report),
      report.createdAt.toISOString(),
      report.submittedAt?.toISOString(),
      report.reviewedAt?.toISOString(),
      report.activities,
      report.results,
      report.blockers,
      report.nextSteps,
    ]),
  ]);
}

export function metricsToCsv(reports: readonly ReportDetail[]): string {
  return toCsv([
    [...identityHeader, "code", "indicateur", "unite", "valeur"],
    ...reports.flatMap((report) =>
      report.metrics.map((item) => [
        ...identity(report),
        item.metric.code,
        item.metric.labelFr,
        item.metric.unit,
        item.value,
      ]),
    ),
  ]);
}
