/**
 * Retention of contact requests (owner decision S4, default 24 months):
 * `ContactSubmission` rows, whatever their status, and the matching analytics
 * events. Never scheduled automatically.
 */

export const CONTACT_SUBMISSION_PATH = "/api/initiative-submission";
export const CONTACT_SUBMISSION_EVENTS = ["FORM_SUBMIT", "COMMERCIAL_ACTION"] as const;
export const DEFAULT_RETENTION_MONTHS = 24;

export type PurgeArgs = { olderThanMonths: number; apply: boolean };

export class PurgeArgsError extends Error {}

/** `defaultMonths: null` makes --older-than mandatory (no retention decided yet). */
export function parsePurgeArgs(
  argv: readonly string[],
  defaultMonths: number | null = DEFAULT_RETENTION_MONTHS,
): PurgeArgs {
  let olderThanMonths = defaultMonths;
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
