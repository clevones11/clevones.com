import Link from "next/link";

import { StatusBadge } from "@/components/workspace/ui";
import type { Locale } from "@/lib/i18n/locales";
import type { ReportListItem } from "@/lib/workspace/access";
import type { WorkspaceContent } from "@/lib/workspace/content";
import { formatRange, toDay } from "@/lib/workspace/dates";
import { workspaceRoutes } from "@/lib/workspace/routes";

export function ReportList({
  rows,
  empty,
  showAuthor,
  locale,
  t,
}: {
  rows: readonly ReportListItem[];
  empty: string;
  showAuthor: boolean;
  locale: Locale;
  t: WorkspaceContent;
}) {
  if (rows.length === 0) {
    return <p className="text-sm text-muted">{empty}</p>;
  }
  return (
    <ul className="divide-y divide-border-subtle">
      {rows.map((report) => (
        <li key={report.id}>
          <Link
            href={`${workspaceRoutes.reports}/${report.id}`}
            prefetch={false}
            className="flex min-h-14 items-center justify-between gap-3 py-3 hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
          >
            <span className="min-w-0">
              <span className="block text-sm font-medium">
                {showAuthor
                  ? `${report.author.firstName} ${report.author.lastName}`
                  : formatRange(toDay(report.startDate), toDay(report.endDate), locale)}
              </span>
              <span className="block text-xs text-muted">
                {t.periods[report.period]}
                {showAuthor ? ` · ${formatRange(toDay(report.startDate), toDay(report.endDate), locale)}` : null}
              </span>
            </span>
            <StatusBadge status={report.status} t={t} />
          </Link>
        </li>
      ))}
    </ul>
  );
}
