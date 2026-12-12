import { Button } from "@/components/ui/button";
import { FormField, Input, Select, Textarea } from "@/components/ui/form-field";
import { ActionForm } from "@/components/workspace/action-form";
import { Panel } from "@/components/workspace/ui";
import type { Locale } from "@/lib/i18n/locales";
import type { WorkspaceActionState } from "@/lib/workspace/action-state";
import type { WorkspaceContent } from "@/lib/workspace/content";
import { MAX_METRIC_VALUE, MAX_TEXT } from "@/lib/workspace/limits";
import { reportPeriods } from "@/lib/workspace/status";

const textFields = ["activities", "results", "blockers", "nextSteps"] as const;

type Metric = { id: string; labelFr: string; labelEn: string; unit: string };

export function MetricInputs({
  metrics,
  values,
  locale,
}: {
  metrics: readonly Metric[];
  values: ReadonlyMap<string, number>;
  locale: Locale;
}) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {metrics.map((metric) => (
        <FormField
          key={metric.id}
          id={`metric-${metric.id}`}
          label={`${locale === "fr" ? metric.labelFr : metric.labelEn}${metric.unit ? ` (${metric.unit})` : ""}`}
        >
          <Input
            id={`metric-${metric.id}`}
            name={`metric.${metric.id}`}
            type="number"
            inputMode="numeric"
            min={0}
            max={MAX_METRIC_VALUE}
            step={1}
            defaultValue={values.get(metric.id) ?? ""}
          />
        </FormField>
      ))}
    </div>
  );
}

export function ReportForm({
  action,
  metrics,
  locale,
  t,
  report,
  creation,
}: {
  action: (state: WorkspaceActionState, formData: FormData) => Promise<WorkspaceActionState>;
  metrics: readonly Metric[];
  locale: Locale;
  t: WorkspaceContent;
  report?: Record<(typeof textFields)[number], string> & { id: string; values: ReadonlyMap<string, number> };
  creation?: { period: string; day: string };
}) {
  return (
    <ActionForm action={action} locale={locale} className="space-y-4">
      {report ? <input type="hidden" name="reportId" value={report.id} /> : null}
      {creation ? (
        <Panel>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField id="period" label={t.form.period} required>
              <Select id="period" name="period" defaultValue={creation.period}>
                {reportPeriods.map((period) => (
                  <option key={period} value={period}>
                    {t.periods[period]}
                  </option>
                ))}
              </Select>
            </FormField>
            <FormField id="day" label={t.form.day} hint={t.form.dayHint} required>
              <Input id="day" name="day" type="date" defaultValue={creation.day} max={creation.day} required />
            </FormField>
          </div>
        </Panel>
      ) : null}
      <Panel>
        <div className="space-y-4">
          {textFields.map((name) => (
            <FormField key={name} id={name} label={t.form[name]} required={name === "activities"}>
              <Textarea id={name} name={name} maxLength={MAX_TEXT} rows={4} defaultValue={report?.[name] ?? ""} />
            </FormField>
          ))}
        </div>
      </Panel>
      <Panel title={t.form.metrics}>
        <p className="mb-4 text-sm text-muted">{t.form.metricsHint}</p>
        <MetricInputs metrics={metrics} values={report?.values ?? new Map()} locale={locale} />
      </Panel>
      <p className="text-sm text-muted">{t.form.submitHint}</p>
      <div className="flex flex-col gap-3 sm:flex-row-reverse sm:justify-end">
        <Button type="submit" name="intent" value="submit">
          {t.form.submit}
        </Button>
        <Button type="submit" name="intent" value="save" variant="outline">
          {t.form.save}
        </Button>
      </div>
    </ActionForm>
  );
}
