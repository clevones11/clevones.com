/**
 * Calendar days as `YYYY-MM-DD` strings. PostgreSQL `date` columns travel as
 * UTC midnight; "today" is the day in Kisangani (UTC+2, no daylight saving).
 */
export const WORKSPACE_TIME_ZONE = "Africa/Lubumbashi";
/** A complete week of daily reports: Monday to Friday. */
export const WORKING_DAYS = 5;

const DAY_MS = 24 * 60 * 60 * 1000;

export function toDay(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function fromDay(day: string): Date {
  return new Date(`${day}T00:00:00.000Z`);
}

export function isDay(value: unknown): value is string {
  if (typeof value !== "string" || !/^20\d{2}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const date = fromDay(value);
  return !Number.isNaN(date.getTime()) && toDay(date) === value;
}

export function today(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: WORKSPACE_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

export function addDays(day: string, days: number): string {
  return toDay(new Date(fromDay(day).getTime() + days * DAY_MS));
}

/** Monday of the week containing `day`. */
export function weekStart(day: string): string {
  return addDays(day, -((fromDay(day).getUTCDay() + 6) % 7));
}

export function weekEnd(day: string): string {
  return addDays(weekStart(day), 6);
}

export function periodBounds(period: "DAILY" | "WEEKLY", day: string): { start: string; end: string } {
  return period === "DAILY" ? { start: day, end: day } : { start: weekStart(day), end: weekEnd(day) };
}

export function formatDay(day: string, locale: "fr" | "en"): string {
  return new Intl.DateTimeFormat(locale === "fr" ? "fr-FR" : "en-GB", {
    timeZone: "UTC",
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(fromDay(day));
}

export function formatRange(start: string, end: string, locale: "fr" | "en"): string {
  return start === end ? formatDay(start, locale) : `${formatDay(start, locale)} – ${formatDay(end, locale)}`;
}

/** Date and time of an event, in Kisangani. */
export function formatDateTime(date: Date, locale: "fr" | "en"): string {
  return new Intl.DateTimeFormat(locale === "fr" ? "fr-FR" : "en-GB", {
    timeZone: WORKSPACE_TIME_ZONE,
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}
