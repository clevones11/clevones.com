import { saveMetricAction, saveTargetsAction } from "@/app/workspace/settings/actions";
import { Button } from "@/components/ui/button";
import { FormField, Input, Select } from "@/components/ui/form-field";
import { ActionForm } from "@/components/workspace/action-form";
import { MetricInputs } from "@/components/workspace/report-form";
import { PageTitle, Panel } from "@/components/workspace/ui";
import type { Locale } from "@/lib/i18n/locales";
import type { WorkspaceContent } from "@/lib/workspace/content";
import { formatRange, isDay, today, weekEnd, weekStart } from "@/lib/workspace/dates";
import { getWorkspacePage, readQuery, type PageQuery } from "@/lib/workspace/page";
import { requireStaff } from "@/lib/workspace/session";
import { TEAM_SCOPE, listMembers, listMetrics, listTargets } from "@/lib/workspace/settings";

type Metric = { id: string; labelFr: string; labelEn: string; unit: string; active: boolean };

function MetricForm({ metric, locale, t }: { metric?: Metric; locale: Locale; t: WorkspaceContent }) {
  const prefix = metric?.id ?? "new";
  return (
    <ActionForm action={saveMetricAction} locale={locale} className="py-4">
      {metric ? <input type="hidden" name="metricId" value={metric.id} /> : null}
      <div className="grid items-end gap-3 sm:grid-cols-[2fr_2fr_1fr_auto_auto]">
        <FormField id={`${prefix}-fr`} label={t.settings.labelFr}>
          <Input id={`${prefix}-fr`} name="labelFr" maxLength={80} defaultValue={metric?.labelFr} required />
        </FormField>
        <FormField id={`${prefix}-en`} label={t.settings.labelEn}>
          <Input id={`${prefix}-en`} name="labelEn" maxLength={80} defaultValue={metric?.labelEn} required />
        </FormField>
        <FormField id={`${prefix}-unit`} label={t.settings.unit}>
          <Input id={`${prefix}-unit`} name="unit" maxLength={20} defaultValue={metric?.unit} />
        </FormField>
        <label className="inline-flex min-h-11 items-center gap-2 text-sm">
          <input type="checkbox" name="active" defaultChecked={metric?.active ?? true} className="h-5 w-5" />
          {t.settings.active}
        </label>
        <Button type="submit" variant="outline">
          {metric ? t.settings.save : t.settings.add}
        </Button>
      </div>
    </ActionForm>
  );
}

export default async function SettingsPage({ searchParams }: PageQuery) {
  await requireStaff("settings.manage");
  const [{ locale, t }, query] = await Promise.all([getWorkspacePage(), readQuery(searchParams)]);
  const requested = query("week");
  const week = weekStart(isDay(requested) ? requested : today());
  const [metrics, members, targets] = await Promise.all([listMetrics(), listMembers(), listTargets(week)]);
  const people = members.filter((member) => member.status === "ACTIVE" && member.staffRole === "STAFF_MEMBER");
  const scope = people.find((member) => member.id === query("scope"))?.id ?? TEAM_SCOPE;
  const values = new Map(targets.filter((target) => target.scopeKey === scope).map((item) => [item.metricId, item.value]));

  return (
    <>
      <PageTitle>{t.settings.title}</PageTitle>
      <Panel title={t.settings.targets} className="mb-4">
        <form method="get" className="mb-6 grid items-end gap-3 sm:grid-cols-[1fr_1fr_auto]">
          <FormField id="week" label={t.settings.week}>
            <Input id="week" name="week" type="date" defaultValue={week} />
          </FormField>
          <FormField id="scope" label={t.settings.scope}>
            <Select id="scope" name="scope" defaultValue={scope}>
              <option value={TEAM_SCOPE}>{t.settings.team}</option>
              {people.map((member) => (
                <option key={member.id} value={member.id}>
                  {member.firstName} {member.lastName}
                </option>
              ))}
            </Select>
          </FormField>
          <Button type="submit" variant="outline">
            {t.settings.show}
          </Button>
        </form>
        <p className="mb-4 text-sm text-muted">
          {formatRange(week, weekEnd(week), locale)}. {t.settings.targetsHint}
        </p>
        <ActionForm
          key={`${week}-${scope}`}
          action={saveTargetsAction}
          locale={locale}
        >
          <input type="hidden" name="week" value={week} />
          <input type="hidden" name="scope" value={scope} />
          <MetricInputs metrics={metrics.filter((metric) => metric.active)} values={values} locale={locale} />
          <Button type="submit" className="mt-4">
            {t.settings.saveTargets}
          </Button>
        </ActionForm>
      </Panel>
      <Panel title={t.settings.metrics}>
        <p className="text-sm text-muted">{t.settings.metricsHint}</p>
        <div className="divide-y divide-border-subtle">
          {metrics.map((metric) => (
            <MetricForm key={metric.id} metric={metric} locale={locale} t={t} />
          ))}
          {/* Remounted once a metric is added, so the fields start empty. */}
          <MetricForm key={`new-${metrics.length}`} locale={locale} t={t} />
        </div>
      </Panel>
    </>
  );
}
