import { ButtonLink } from "@/components/ui/button";
import { ReportList } from "@/components/workspace/report-list";
import { PageTitle, Panel, StatusBadge } from "@/components/workspace/ui";
import { prisma } from "@/lib/db/prisma";
import { findOwnReport, listReports } from "@/lib/workspace/access";
import { formatRange, fromDay, periodBounds, today } from "@/lib/workspace/dates";
import { getWorkspacePage } from "@/lib/workspace/page";
import { can } from "@/lib/workspace/roles";
import { workspaceRoutes } from "@/lib/workspace/routes";
import { requireStaff } from "@/lib/workspace/session";
import { isEditable, reportPeriods } from "@/lib/workspace/status";

const SHORT_LIST = { take: 10 };

export default async function WorkspaceHomePage() {
  const actor = await requireStaff();
  const { locale, t } = await getWorkspacePage();
  const title = <PageTitle>{`${t.home.hello} ${actor.firstName}`}</PageTitle>;

  if (!can(actor, "report.write")) {
    const { rows } = await listReports(actor, { status: "SUBMITTED" }, { take: 20 }, prisma);
    return (
      <>
        {title}
        <Panel title={t.home.toReview}>
          <ReportList rows={rows} empty={t.home.nothingToReview} showAuthor locale={locale} t={t} />
        </Panel>
      </>
    );
  }

  const day = today();
  const current = await Promise.all(
    reportPeriods.map(async (period) => {
      const bounds = periodBounds(period, day);
      return { period, bounds, report: await findOwnReport(actor, { period, startDate: fromDay(bounds.start) }, prisma) };
    }),
  );
  const [feedback, drafts] = await Promise.all([
    listReports(actor, { status: "CHANGES_REQUESTED" }, SHORT_LIST, prisma),
    listReports(actor, { status: "DRAFT" }, SHORT_LIST, prisma),
  ]);
  return (
    <>
      {title}
      <div className="grid gap-4 sm:grid-cols-2">
        {current.map(({ period, bounds, report }) => (
          <Panel key={period} title={period === "DAILY" ? t.home.daily : t.home.weekly}>
            <div className="mb-4 flex items-center justify-between gap-3 text-sm text-muted">
              <span>{formatRange(bounds.start, bounds.end, locale)}</span>
              {report ? <StatusBadge status={report.status} t={t} /> : <span>{t.home.notStarted}</span>}
            </div>
            <ButtonLink
              prefetch={false}
              className="w-full"
              variant={report && !isEditable(report.status) ? "outline" : "primary"}
              href={
                !report
                  ? `${workspaceRoutes.newReport}?period=${period}`
                  : `${workspaceRoutes.reports}/${report.id}${isEditable(report.status) ? "/edit" : ""}`
              }
            >
              {!report ? t.home.start : isEditable(report.status) ? t.home.resume : t.home.open}
            </ButtonLink>
          </Panel>
        ))}
        <Panel title={t.home.feedback}>
          <ReportList rows={feedback.rows} empty={t.home.noFeedback} showAuthor={false} locale={locale} t={t} />
        </Panel>
        <Panel title={t.home.drafts}>
          <ReportList rows={drafts.rows} empty={t.home.noDrafts} showAuthor={false} locale={locale} t={t} />
        </Panel>
      </div>
    </>
  );
}
