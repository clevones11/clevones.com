import Link from "next/link";

import { PageTitle, Panel, StateBadge, TextLink } from "@/components/workspace/ui";
import { progress, type Cell } from "@/lib/workspace/dashboard";
import { addDays, formatRange, isDay, today } from "@/lib/workspace/dates";
import { getWorkspacePage, readQuery, type PageQuery } from "@/lib/workspace/page";
import { workspaceRoutes } from "@/lib/workspace/routes";
import { requireStaff } from "@/lib/workspace/session";
import { loadWeek } from "@/lib/workspace/week";

export default async function DashboardPage({ searchParams }: PageQuery) {
  const actor = await requireStaff("dashboard.read");
  const [{ locale, t }, query] = await Promise.all([getWorkspacePage(), readQuery(searchParams)]);
  const requested = query("week");
  const { start, end, members, metrics, dashboard } = await loadWeek(actor, isDay(requested) ? requested : today());
  const names = new Map(members.map((member) => [member.id, `${member.firstName} ${member.lastName}`]));
  const label = (metric: (typeof metrics)[number]) => (locale === "fr" ? metric.labelFr : metric.labelEn);
  const number = (value: number) => value.toLocaleString(locale);
  const percent = (cell: Cell) => {
    const value = progress(cell);
    return value === null ? t.dashboard.noTarget : `${number(value)} %`;
  };
  const missing = dashboard.members.filter((member) => dashboard.missing.includes(member.id));

  return (
    <>
      <PageTitle aside={<TextLink href={`${workspaceRoutes.settings}?week=${start}`}>{t.dashboard.setTargets}</TextLink>}>
        {t.dashboard.title}
      </PageTitle>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-x-4">
        <TextLink href={`${workspaceRoutes.dashboard}?week=${addDays(start, -7)}`}>{t.dashboard.previous}</TextLink>
        <p className="order-first w-full text-center text-sm font-medium sm:order-none sm:w-auto" data-testid="week-range">
          {formatRange(start, end, locale)}
        </p>
        <TextLink href={`${workspaceRoutes.dashboard}?week=${addDays(start, 7)}`}>{t.dashboard.next}</TextLink>
      </div>

      <Panel title={t.dashboard.team} className="mb-4">
        <table className="w-full text-sm">
          <thead className="text-left text-xs text-muted">
            <tr>
              <th scope="col" className="pb-2 font-medium">{t.dashboard.metric}</th>
              <th scope="col" className="pb-2 pl-2 text-right font-medium">{t.dashboard.total}</th>
              <th scope="col" className="pb-2 pl-2 text-right font-medium">{t.dashboard.target}</th>
              <th scope="col" className="pb-2 pl-2 text-right font-medium">{t.dashboard.progress}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border-subtle">
            {metrics.map((metric) => {
              const cell = dashboard.team[metric.id]!;
              return (
                <tr key={metric.id}>
                  <th scope="row" className="py-2.5 text-left font-normal">{label(metric)}</th>
                  <td className="py-2.5 pl-2 text-right font-semibold tabular-nums">{number(cell.value)}</td>
                  <td className="py-2.5 pl-2 text-right tabular-nums">
                    {cell.target === null ? t.dashboard.noTarget : number(cell.target)}
                  </td>
                  <td className="py-2.5 pl-2 text-right whitespace-nowrap tabular-nums">{percent(cell)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <p className="mt-4 text-xs text-muted">{t.dashboard.note}</p>
      </Panel>

      <Panel title={t.dashboard.missing} className="mb-4">
        {members.length === 0 ? (
          <p className="text-sm text-muted">{t.dashboard.noMembers}</p>
        ) : missing.length === 0 ? (
          <p className="text-sm text-muted">{t.dashboard.noMissing}</p>
        ) : (
          <ul className="divide-y divide-border-subtle" data-testid="missing-reports">
            {missing.map((member) => (
              <li key={member.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                <span>
                  {names.get(member.id)}
                  {member.days > 0 ? (
                    <span className="text-muted">
                      {" "}
                      · {member.days} {t.dashboard.days}
                    </span>
                  ) : null}
                </span>
                <StateBadge state={member.state} t={t} />
              </li>
            ))}
          </ul>
        )}
      </Panel>

      {members.length > 0 ? (
        <Panel title={t.dashboard.byPerson}>
          {/* Wide table: scrolls inside the panel, never the page. */}
          <div className="overflow-x-auto" tabIndex={0} role="region" aria-label={t.dashboard.byPerson}>
            <table className="w-full min-w-[44rem] text-sm">
              <thead className="text-left align-bottom text-xs text-muted">
                <tr>
                  <th scope="col" className="pb-2 font-medium">{t.dashboard.person}</th>
                  <th scope="col" className="pb-2 pl-3 font-medium">{t.dashboard.state}</th>
                  {metrics.map((metric) => (
                    <th key={metric.id} scope="col" className="pb-2 pl-3 text-right font-medium">{label(metric)}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle">
                {dashboard.members.map((member) => (
                  <tr key={member.id}>
                    <th scope="row" className="py-2.5 text-left font-normal">
                      <Link
                        href={`${workspaceRoutes.reports}?${new URLSearchParams({ author: member.id, from: start, to: end })}`}
                        prefetch={false}
                        className="underline underline-offset-2"
                      >
                        {names.get(member.id)}
                      </Link>
                    </th>
                    <td className="py-2.5 pl-3">
                      <StateBadge state={member.state} t={t} />
                    </td>
                    {metrics.map((metric) => {
                      const cell = member.cells[metric.id]!;
                      return (
                        <td key={metric.id} className="py-2.5 pl-3 text-right tabular-nums">
                          {number(cell.value)}
                          {cell.target === null ? null : <span className="text-muted"> / {number(cell.target)}</span>}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      ) : null}
    </>
  );
}
