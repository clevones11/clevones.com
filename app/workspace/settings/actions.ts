"use server";

import { revalidatePath } from "next/cache";

import { getRequestAuditContext } from "@/lib/auth/request-context";
import type { WorkspaceActionState } from "@/lib/workspace/action-state";
import { parseMetricValues } from "@/lib/workspace/reports";
import { workspaceRoutes } from "@/lib/workspace/routes";
import { runAction } from "@/lib/workspace/run-action";
import { requireStaffMutation } from "@/lib/workspace/session";
import { saveMetric, saveTargets } from "@/lib/workspace/settings";

const field = (formData: FormData, name: string) => String(formData.get(name) ?? "");

export async function saveMetricAction(_state: WorkspaceActionState, formData: FormData): Promise<WorkspaceActionState> {
  const actor = await requireStaffMutation("settings.manage");
  const ctx = await getRequestAuditContext();
  const result = await runAction(() =>
    saveMetric(
      actor,
      {
        id: field(formData, "metricId") || undefined,
        labelFr: field(formData, "labelFr"),
        labelEn: field(formData, "labelEn"),
        unit: field(formData, "unit"),
        active: formData.get("active") === "on",
      },
      ctx,
    ),
  );
  if (!result.ok) {
    return { error: result.error };
  }
  revalidatePath(workspaceRoutes.settings);
  return { ok: true };
}

export async function saveTargetsAction(_state: WorkspaceActionState, formData: FormData): Promise<WorkspaceActionState> {
  const actor = await requireStaffMutation("settings.manage");
  const ctx = await getRequestAuditContext();
  const result = await runAction(() =>
    saveTargets(
      actor,
      { day: field(formData, "week"), scope: field(formData, "scope"), values: parseMetricValues(formData.entries()) },
      ctx,
    ),
  );
  if (!result.ok) {
    return { error: result.error };
  }
  revalidatePath(workspaceRoutes.settings);
  return { ok: true };
}
