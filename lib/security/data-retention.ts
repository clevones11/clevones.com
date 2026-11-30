/**
 * Retention of contact-form traces (owner decision S4, default 24 months).
 *
 * Contact submissions are not stored in the database: they are e-mailed.
 * The only persisted trace is first-party analytics (`AnalyticsEvent`
 * FORM_SUBMIT / COMMERCIAL_ACTION on `/api/initiative-submission`), which
 * this purge targets. Never scheduled automatically.
 */

export const CONTACT_SUBMISSION_PATH = "/api/initiative-submission";
export const CONTACT_SUBMISSION_EVENTS = ["FORM_SUBMIT", "COMMERCIAL_ACTION"] as const;
export const DEFAULT_RETENTION_MONTHS = 24;

export type PurgeArgs = { olderThanMonths: number; apply: boolean };

export class PurgeArgsError extends Error {}

export function parsePurgeArgs(argv: readonly string[]): PurgeArgs {
  let olderThanMonths: number | null = null;
  let apply = false;
  let dryRun = false;
  for (const arg of argv) {
    const match = /^--older-than=(\d+)$/.exec(arg);
    if (match) {
      olderThanMonths = Number.parseInt(match[1]!, 10);
    } else if (arg === "--apply") {
      apply = true;
    } else if (arg === "--dry-run") {
      dryRun = true;
    } else {
      throw new PurgeArgsError(`Argument inconnu : ${arg}`);
    }
  }
  if (olderThanMonths === null) {
    throw new PurgeArgsError("--older-than=<mois> est obligatoire.");
  }
  if (olderThanMonths < 1 || olderThanMonths > 120) {
    throw new PurgeArgsError("--older-than doit être compris entre 1 et 120 mois.");
  }
  if (apply && dryRun) {
    throw new PurgeArgsError("--apply et --dry-run sont incompatibles.");
  }
  return { olderThanMonths, apply };
}

/** Calendar-month cutoff in UTC (31 March − 1 month → 28/29 February). */
export function retentionCutoff(now: Date, months: number): Date {
  const cutoff = new Date(now.getTime());
  const day = cutoff.getUTCDate();
  cutoff.setUTCDate(1);
  cutoff.setUTCMonth(cutoff.getUTCMonth() - months);
  const lastDay = new Date(Date.UTC(cutoff.getUTCFullYear(), cutoff.getUTCMonth() + 1, 0)).getUTCDate();
  cutoff.setUTCDate(Math.min(day, lastDay));
  return cutoff;
}
