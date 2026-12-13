import { reviewReportAction } from "@/app/workspace/reports/actions";
import { Button, ButtonLink } from "@/components/ui/button";
import { FormField, Textarea } from "@/components/ui/form-field";
import { ActionForm } from "@/components/workspace/action-form";
import { ReportComments } from "@/components/workspace/report-comments";
import { PageTitle, Panel, StatusBadge, TextLink } from "@/components/workspace/ui";
import { formatDateTime, formatRange, toDay } from "@/lib/workspace/dates";
import { MAX_TEXT } from "@/lib/workspace/limits";
import { getWorkspacePage } from "@/lib/workspace/page";
import { can } from "@/lib/workspace/roles";
import { workspaceRoutes } from "@/lib/workspace/routes";
import { loadReportPage } from "@/lib/workspace/run-action";
import { requireStaff } from "@/lib/workspace/session";
import { isCommentable, isEditable } from "@/lib/workspace/status";

export default async function ReportPage({ params }: { params: Promise<{ id: string }> }) {
  const actor = await requireStaff();
  const report = await loadReportPage(actor, (await params).id);
  const { locale, t } = await getWorkspacePage();
  const dates = [
    [t.report.created, report.createdAt],
    [t.report.submitted, report.submittedAt],
    [t.report.reviewed, report.reviewedAt],
  ] as const;
  return (
    <div className="mx-auto max-w-2xl">
      <TextLink href={workspaceRoutes.reports} prefetch={false}>
        {t.report.back}
      </TextLink>
      <PageTitle aside={<StatusBadge status={report.status} t={t} />}>
        {`${t.periods[report.period]} · ${formatRange(toDay(report.startDate), toDay(report.endDate), locale)}`}
      </PageTitle>
      <Panel className="mb-4">
        <dl className="grid grid-cols-2 gap-3 text-sm">
          <div>
            <dt className="text-xs text-muted">{t.report.author}</dt>
            <dd>
              {report.author.firstName} {report.author.lastName}
            </dd>
          </div>
          {dates.map(([label, date]) =>
            date ? (
              <div key={label}>
                <dt className="text-xs text-muted">{label}</dt>
                <dd>{formatDateTime(date, locale)}</dd>
              </div>
            ) : null,
          )}
        </dl>
        {report.authorId === actor.id && isEditable(report.status) && can(actor, "report.write") ? (
          <ButtonLink href={`${workspaceRoutes.reports}/${report.id}/edit`} prefetch={false} className="mt-4">
            {t.report.edit}
          </ButtonLink>
        ) : null}
      </Panel>
      <Panel className="mb-4">
        <div className="space-y-5">
          {(["activities", "results", "blockers", "nextSteps"] as const).map((name) => (
            <div key={name}>
              <h2 className="text-sm font-semibold">{t.form[name]}</h2>
              <p className="mt-1 text-sm break-words whitespace-pre-wrap">{report[name] || t.report.noValue}</p>
            </div>
          ))}
        </div>
      </Panel>
      <Panel title={t.form.metrics} className="mb-4">
        {report.metrics.length === 0 ? <p className="text-sm text-muted">{t.report.noMetrics}</p> : null}
        <dl className="divide-y divide-border-subtle">
          {report.metrics.map((item) => (
            <div key={item.id} className="flex justify-between gap-4 py-2 text-sm">
              <dt>{locale === "fr" ? item.metric.labelFr : item.metric.labelEn}</dt>
              <dd className="font-medium tabular-nums">
                {item.value.toLocaleString(locale)} {item.metric.unit}
              </dd>
            </div>
          ))}
        </dl>
      </Panel>
      <ReportComments comments={report.comments} locale={locale} t={t} />
      {can(actor, "report.review") && isCommentable(report.status) ? (
        <Panel title={t.report.reviewTitle}>
          {/* Keyed by status: the comment field starts empty after each decision. */}
          <ActionForm
            key={`${report.status}-${report.comments.length}`}
            action={reviewReportAction}
            locale={locale}
            className="space-y-4"
          >
            <input type="hidden" name="reportId" value={report.id} />
            <FormField id="comment" label={t.report.comment} hint={report.status === "SUBMITTED" ? t.report.reviewHint : undefined}>
              <Textarea id="comment" name="comment" maxLength={MAX_TEXT} rows={3} />
            </FormField>
            <div className="flex flex-col gap-3 sm:flex-row">
              {report.status === "SUBMITTED" ? (
                <>
                  <Button type="submit" name="intent" value="review">
                    {t.report.review}
                  </Button>
                  <Button type="submit" name="intent" value="requestChanges" variant="secondary">
                    {t.report.requestChanges}
                  </Button>
                </>
              ) : null}
              <Button type="submit" name="intent" value="comment" variant="outline">
                {t.report.addComment}
              </Button>
            </div>
          </ActionForm>
        </Panel>
      ) : null}
    </div>
  );
}
