import { createReportAction } from "@/app/workspace/reports/actions";
import { ReportForm } from "@/components/workspace/report-form";
import { PageTitle } from "@/components/workspace/ui";
import { today } from "@/lib/workspace/dates";
import { getWorkspacePage, readQuery, type PageQuery } from "@/lib/workspace/page";
import { requireStaff } from "@/lib/workspace/session";
import { listMetrics } from "@/lib/workspace/settings";

export default async function NewReportPage({ searchParams }: PageQuery) {
  await requireStaff("report.write");
  const [{ locale, t }, query, metrics] = await Promise.all([
    getWorkspacePage(),
    readQuery(searchParams),
    listMetrics(undefined, { activeOnly: true }),
  ]);
  return (
    <div className="mx-auto max-w-2xl">
      <PageTitle>{t.form.newTitle}</PageTitle>
      <ReportForm
        action={createReportAction}
        metrics={metrics}
        locale={locale}
        t={t}
        creation={{ period: query("period") === "WEEKLY" ? "WEEKLY" : "DAILY", day: today() }}
      />
    </div>
  );
}
