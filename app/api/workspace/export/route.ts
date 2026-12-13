import { NextResponse } from "next/server";

import { auditActions, writeAuditLog } from "@/lib/admin/audit";
import { getRequestAuditContext } from "@/lib/auth/request-context";
import { isStepUpFresh } from "@/lib/auth/step-up";
import { prisma } from "@/lib/db/prisma";
import { readReportsForExport } from "@/lib/workspace/access";
import { MAX_EXPORT_REPORTS, exportKinds, metricsToCsv, reportsToCsv, type ExportKind } from "@/lib/workspace/export";
import { parseFilterValues, toReportFilters } from "@/lib/workspace/filters";
import { can } from "@/lib/workspace/roles";
import { workspaceRoutes } from "@/lib/workspace/routes";
import { assertWorkspaceSameOrigin } from "@/lib/workspace/same-origin";
import { getOptionalStaffActor } from "@/lib/workspace/session";

export const runtime = "nodejs";

const refuse = (status: number, error: string) =>
  NextResponse.json({ error }, { status, headers: { "Cache-Control": "no-store" } });

/** CSV of the filtered reports or figures. Plain form post: a stale step-up redirects. */
export async function POST(request: Request) {
  const sameOrigin = assertWorkspaceSameOrigin(request);
  if (!sameOrigin.ok) {
    return sameOrigin.response;
  }
  const actor = await getOptionalStaffActor();
  if (!actor) {
    return refuse(401, "Non authentifié.");
  }
  if (!can(actor, "report.export")) {
    return refuse(403, "Accès refusé.");
  }
  const form = await request.formData().catch(() => null);
  const kind = form?.get("kind");
  if (!form || !(exportKinds as readonly unknown[]).includes(kind)) {
    return refuse(400, "Export inconnu.");
  }
  const filters = parseFilterValues((name) => form.get(name));
  if (!isStepUpFresh(actor.mfaVerifiedAt)) {
    const back = `${workspaceRoutes.reports}?${new URLSearchParams(filters)}`;
    return new NextResponse(null, {
      status: 303,
      headers: { Location: `${workspaceRoutes.stepUp}?next=${encodeURIComponent(back)}` },
    });
  }

  const reports = await readReportsForExport(actor, toReportFilters(filters), MAX_EXPORT_REPORTS + 1, prisma);
  if (reports.length > MAX_EXPORT_REPORTS) {
    return refuse(413, `Plus de ${MAX_EXPORT_REPORTS} rapports : affinez les filtres.`);
  }
  await writeAuditLog({
    actorId: actor.id,
    action: auditActions.REPORTS_EXPORTED,
    entityType: "ActivityReport",
    metadata: { kind: kind as ExportKind, count: reports.length, ...filters },
    ...(await getRequestAuditContext()),
  });
  return new NextResponse(kind === "metrics" ? metricsToCsv(reports) : reportsToCsv(reports), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${kind === "metrics" ? "indicateurs" : "rapports"}-${new Date().toISOString().slice(0, 10)}.csv"`,
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
