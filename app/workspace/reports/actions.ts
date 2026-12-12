"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { getRequestAuditContext } from "@/lib/auth/request-context";
import { prisma } from "@/lib/db/prisma";
import { findOwnReport } from "@/lib/workspace/access";
import type { WorkspaceActionState } from "@/lib/workspace/action-state";
import { fromDay, isDay, periodBounds } from "@/lib/workspace/dates";
import { WorkspaceError } from "@/lib/workspace/errors";
import {
  createReport,
  isReviewAction,
  parseMetricValues,
  periodSchema,
  reportContentSchema,
  reviewReport,
  updateReport,
} from "@/lib/workspace/reports";
import { workspaceRoutes } from "@/lib/workspace/routes";
import { runAction } from "@/lib/workspace/run-action";
import { requireStaffMutation } from "@/lib/workspace/session";

function parseReportForm(formData: FormData) {
  const content = reportContentSchema.safeParse({
    activities: formData.get("activities"),
    results: formData.get("results"),
    blockers: formData.get("blockers"),
    nextSteps: formData.get("nextSteps"),
  });
  if (!content.success) {
    throw new WorkspaceError("invalid");
  }
  return {
    content: content.data,
    metrics: parseMetricValues(formData.entries()),
    submit: formData.get("intent") === "submit",
  };
}

function afterSave(reportId: string, submitted: boolean): never {
  redirect(`${workspaceRoutes.reports}/${reportId}${submitted ? "" : "/edit?saved=1"}`);
}

export async function createReportAction(_state: WorkspaceActionState, formData: FormData): Promise<WorkspaceActionState> {
  const actor = await requireStaffMutation("report.write");
  const ctx = await getRequestAuditContext();
  const period = periodSchema.safeParse(formData.get("period"));
  const day = String(formData.get("day") ?? "");
  const result = await runAction(async () => {
    if (!period.success) {
      throw new WorkspaceError("invalid");
    }
    const input = parseReportForm(formData);
    const id = await createReport(actor, { ...input, period: period.data, day }, ctx);
    return { id, submitted: input.submit };
  });
  if (!result.ok) {
    if (result.error === "exists" && period.success && isDay(day)) {
      const startDate = fromDay(periodBounds(period.data, day).start);
      const existing = await findOwnReport(actor, { period: period.data, startDate }, prisma);
      return { error: "exists", existingId: existing?.id };
    }
    return { error: result.error };
  }
  afterSave(result.value.id, result.value.submitted);
}

export async function updateReportAction(_state: WorkspaceActionState, formData: FormData): Promise<WorkspaceActionState> {
  const actor = await requireStaffMutation("report.write");
  const ctx = await getRequestAuditContext();
  const id = String(formData.get("reportId") ?? "");
  const result = await runAction(async () => {
    const input = parseReportForm(formData);
    await updateReport(actor, id, input, ctx);
    return input.submit;
  });
  if (!result.ok) {
    return { error: result.error };
  }
  afterSave(id, result.value);
}

export async function reviewReportAction(_state: WorkspaceActionState, formData: FormData): Promise<WorkspaceActionState> {
  const actor = await requireStaffMutation("report.review");
  const ctx = await getRequestAuditContext();
  const id = String(formData.get("reportId") ?? "");
  const action = formData.get("intent");
  const result = await runAction(async () => {
    if (!isReviewAction(action)) {
      throw new WorkspaceError("invalid");
    }
    await reviewReport(actor, id, { action, comment: String(formData.get("comment") ?? "") }, ctx);
  });
  if (!result.ok) {
    return { error: result.error };
  }
  revalidatePath(`${workspaceRoutes.reports}/${id}`);
  redirect(`${workspaceRoutes.reports}/${id}`);
}
