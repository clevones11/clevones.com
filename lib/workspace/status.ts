export const reportStatuses = ["DRAFT", "SUBMITTED", "CHANGES_REQUESTED", "REVIEWED"] as const;
export type ReportStatus = (typeof reportStatuses)[number];
export const reportPeriods = ["DAILY", "WEEKLY"] as const;
export type ReportPeriod = (typeof reportPeriods)[number];

/**
 * Report life cycle. The author edits and submits; the direction reviews or
 * sends back. REVIEWED is final.
 */
const transitions = {
  submit: { from: ["DRAFT", "CHANGES_REQUESTED"], to: "SUBMITTED" },
  requestChanges: { from: ["SUBMITTED"], to: "CHANGES_REQUESTED" },
  review: { from: ["SUBMITTED"], to: "REVIEWED" },
} as const satisfies Record<string, { from: readonly ReportStatus[]; to: ReportStatus }>;

export type ReportTransition = keyof typeof transitions;

export function nextStatus(status: ReportStatus, transition: ReportTransition): ReportStatus | null {
  const rule = transitions[transition];
  return (rule.from as readonly ReportStatus[]).includes(status) ? rule.to : null;
}

export function transitionSources(transition: ReportTransition): ReportStatus[] {
  return [...transitions[transition].from];
}

/** Statuses in which the author may still change the content. */
export const editableStatuses: ReportStatus[] = ["DRAFT", "CHANGES_REQUESTED"];

export function isEditable(status: ReportStatus): boolean {
  return editableStatuses.includes(status);
}

/** Comments need a report that was sent at least once. */
export function isCommentable(status: ReportStatus): boolean {
  return status !== "DRAFT";
}

/** Figures count on the dashboard once sent, and until sent back. */
export const countedStatuses: ReportStatus[] = ["SUBMITTED", "REVIEWED"];
