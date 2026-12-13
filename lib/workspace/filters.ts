import type { ReportFilters } from "@/lib/workspace/access";
import { fromDay, isDay } from "@/lib/workspace/dates";
import { reportPeriods, reportStatuses } from "@/lib/workspace/status";

export const filterFields = ["author", "period", "status", "from", "to"] as const;
export type FilterValues = Partial<Record<(typeof filterFields)[number], string>>;

/** Query string or form fields; anything unknown is dropped. */
export function parseFilterValues(get: (name: string) => unknown): FilterValues {
  const read = (name: string) => {
    const value = get(name);
    return typeof value === "string" ? value : "";
  };
  const values: FilterValues = {};
  if (/^[a-z0-9-]{8,64}$/i.test(read("author"))) values.author = read("author");
  if ((reportPeriods as readonly string[]).includes(read("period"))) values.period = read("period");
  if ((reportStatuses as readonly string[]).includes(read("status"))) values.status = read("status");
  if (isDay(read("from"))) values.from = read("from");
  if (isDay(read("to"))) values.to = read("to");
  return values;
}

export function toReportFilters(values: FilterValues): ReportFilters {
  return {
    authorId: values.author,
    period: values.period as ReportFilters["period"],
    status: values.status as ReportFilters["status"],
    from: values.from ? fromDay(values.from) : undefined,
    to: values.to ? fromDay(values.to) : undefined,
  };
}
