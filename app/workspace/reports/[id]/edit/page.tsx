import { redirect } from "next/navigation";

import { updateReportAction } from "@/app/workspace/reports/actions";
import { ReportComments } from "@/components/workspace/report-comments";
import { ReportForm } from "@/components/workspace/report-form";
import { PageTitle, StatusBadge } from "@/components/workspace/ui";
import { formatRange, toDay } from "@/lib/workspace/dates";
import { getWorkspacePage, readQuery, type PageQuery } from "@/lib/workspace/page";
import { workspaceRoutes } from "@/lib/workspace/routes";
import { loadReportPage } from "@/lib/workspace/run-action";
import { requireStaff } from "@/lib/workspace/session";
import { listMetrics } from "@/lib/workspace/settings";
import { isEditable } from "@/lib/workspace/status";

export default async function EditReportPage({ params, searchParams }: PageQuery & { params: Promise<{ id: string }> }) {
  const actor = await requireStaff("report.write");
  const report = await loadReportPage(actor, (await params).id);
  if (report.authorId !== actor.id || !isEditable(report.status)) {
    redirect(`${workspaceRoutes.reports}/${report.id}`);
  }
  const [{ locale, t }, query, catalogue] = await Promise.all([getWorkspacePage(), readQuery(searchParams), listMetrics()]);
  const values = new Map(report.metrics.map((item) => [item.metricId, item.value]));
  return (
    <div className="mx-auto max-w-2xl">
      <PageTitle aside={<StatusBadge status={report.status} t={t} />}>{t.form.editTitle}</PageTitle>
      <p className="mb-4 text-sm text-muted">
        {t.periods[report.period]} · {formatRange(toDay(report.startDate), toDay(report.endDate), locale)}
      </p>
      {query("saved") ? (
        <p role="status" className="mb-4 rounded-sm border border-gold/60 bg-gold-subtle px-4 py-3 text-sm">
          {t.form.saved}
        </p>
      ) : null}
      {report.comments.length > 0 ? <ReportComments comments={report.comments} locale={locale} t={t} /> : null}
      <ReportForm
        action={updateReportAction}
        metrics={catalogue.filter((metric) => metric.active || values.has(metric.id))}
        locale={locale}
        t={t}
        report={{
          id: report.id,
          activities: report.activities,
          results: report.results,
          blockers: report.blockers,
          nextSteps: report.nextSteps,
          values,
        }}
      />
    </div>
  );
}
