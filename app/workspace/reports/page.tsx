import { Button, ButtonLink } from "@/components/ui/button";
import { FormField, Input, Select } from "@/components/ui/form-field";
import { ReportList } from "@/components/workspace/report-list";
import { PageTitle, Panel, TextLink } from "@/components/workspace/ui";
import { prisma } from "@/lib/db/prisma";
import { listReports } from "@/lib/workspace/access";
import { exportKinds } from "@/lib/workspace/export";
import { parseFilterValues, toReportFilters } from "@/lib/workspace/filters";
import { getWorkspacePage, readQuery, type PageQuery } from "@/lib/workspace/page";
import { can } from "@/lib/workspace/roles";
import { workspaceRoutes } from "@/lib/workspace/routes";
import { requireStaff } from "@/lib/workspace/session";
import { listMembers } from "@/lib/workspace/settings";
import { reportPeriods, reportStatuses } from "@/lib/workspace/status";

const PAGE_SIZE = 25;

export default async function ReportsPage({ searchParams }: PageQuery) {
  const actor = await requireStaff();
  const manager = can(actor, "report.readAll");
  const [{ locale, t }, query] = await Promise.all([getWorkspacePage(), readQuery(searchParams)]);
  const filters = parseFilterValues(query);
  if (!manager) {
    delete filters.author;
  }
  const page = Math.min(Math.max(Number.parseInt(query("page") ?? "1", 10) || 1, 1), 1000);
  const [{ rows, hasMore }, members] = await Promise.all([
    listReports(actor, toReportFilters(filters), { skip: (page - 1) * PAGE_SIZE, take: PAGE_SIZE }, prisma),
    manager ? listMembers() : [],
  ]);
  const pageHref = (target: number) =>
    `${workspaceRoutes.reports}?${new URLSearchParams({ ...filters, page: String(target) })}`;

  return (
    <>
      <PageTitle
        aside={
          can(actor, "report.write") ? (
            <ButtonLink href={workspaceRoutes.newReport} prefetch={false}>
              {t.list.create}
            </ButtonLink>
          ) : null
        }
      >
        {manager ? t.list.all : t.list.mine}
      </PageTitle>
      <Panel className="mb-4">
        <form method="get" className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {manager ? (
            <FormField id="author" label={t.list.person} className="col-span-2 sm:col-span-1">
              <Select id="author" name="author" defaultValue={filters.author ?? ""}>
                <option value="">{t.list.everyone}</option>
                {members.map((member) => (
                  <option key={member.id} value={member.id}>
                    {member.firstName} {member.lastName}
                  </option>
                ))}
              </Select>
            </FormField>
          ) : null}
          <FormField id="period" label={t.list.period}>
            <Select id="period" name="period" defaultValue={filters.period ?? ""}>
              <option value="">{t.list.any}</option>
              {reportPeriods.map((period) => (
                <option key={period} value={period}>
                  {t.periods[period]}
                </option>
              ))}
            </Select>
          </FormField>
          <FormField id="status" label={t.list.status}>
            <Select id="status" name="status" defaultValue={filters.status ?? ""}>
              <option value="">{t.list.any}</option>
              {reportStatuses.map((status) => (
                <option key={status} value={status}>
                  {t.statuses[status]}
                </option>
              ))}
            </Select>
          </FormField>
          <FormField id="from" label={t.list.from}>
            <Input id="from" name="from" type="date" defaultValue={filters.from ?? ""} />
          </FormField>
          <FormField id="to" label={t.list.to}>
            <Input id="to" name="to" type="date" defaultValue={filters.to ?? ""} />
          </FormField>
          <div className="col-span-2 flex items-center gap-4 sm:col-span-3 lg:col-span-5">
            <Button type="submit" variant="outline">
              {t.list.filter}
            </Button>
            <TextLink href={workspaceRoutes.reports} prefetch={false}>
              {t.list.reset}
            </TextLink>
          </div>
        </form>
      </Panel>
      <Panel>
        <ReportList rows={rows} empty={t.list.empty} showAuthor={manager} locale={locale} t={t} />
        {page > 1 || hasMore ? (
          <div className="mt-4 flex items-center justify-between gap-4 text-sm text-muted">
            <span>{page > 1 ? <TextLink href={pageHref(page - 1)}>{t.list.previous}</TextLink> : null}</span>
            <span>
              {t.list.page} {page}
            </span>
            <span>{hasMore ? <TextLink href={pageHref(page + 1)}>{t.list.next}</TextLink> : null}</span>
          </div>
        ) : null}
      </Panel>
      {can(actor, "report.export") ? (
        <Panel title={t.exports.title} className="mt-4">
          <p className="mb-4 text-sm text-muted">{t.exports.intro}</p>
          <form method="post" action={workspaceRoutes.exportApi} className="flex flex-col gap-3 sm:flex-row">
            {Object.entries(filters).map(([name, value]) => (
              <input key={name} type="hidden" name={name} value={value} />
            ))}
            {exportKinds.map((kind) => (
              <Button key={kind} type="submit" name="kind" value={kind} variant="outline">
                {t.exports[kind]}
              </Button>
            ))}
          </form>
        </Panel>
      ) : null}
    </>
  );
}
