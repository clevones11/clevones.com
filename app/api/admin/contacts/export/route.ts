import { NextResponse } from "next/server";

import { auditActions, writeAuditLog } from "@/lib/admin/audit";
import { getRequestAuditContext } from "@/lib/auth/request-context";
import { getOptionalAdminActor } from "@/lib/auth/require-admin";
import { adminRoutes } from "@/lib/auth/routes";
import { isStepUpFresh } from "@/lib/auth/step-up";
import { contactsToCsv, contactWhere, parseContactFilters } from "@/lib/contact/admin";
import { prisma } from "@/lib/db/prisma";
import { assertSameOriginMutation } from "@/lib/http/same-origin";

export const runtime = "nodejs";

const MAX_ROWS = 5000;

/** CSV of the filtered list. Plain form post, so a stale step-up redirects. */
export async function POST(request: Request) {
  const sameOrigin = assertSameOriginMutation(request);
  if (!sameOrigin.ok) {
    return sameOrigin.response;
  }
  const actor = await getOptionalAdminActor();
  if (!actor) {
    return NextResponse.json({ error: "Non authentifié." }, { status: 401 });
  }
  if (!isStepUpFresh(actor.mfaVerifiedAt)) {
    return new NextResponse(null, {
      status: 303,
      headers: { Location: `${adminRoutes.stepUp}?next=${encodeURIComponent(adminRoutes.contacts)}` },
    });
  }

  const form = await request.formData();
  const filters = parseContactFilters({
    intent: form.get("intent"),
    status: form.get("status"),
    offer: form.get("offer"),
  });
  const rows = await prisma.contactSubmission.findMany({
    where: contactWhere(filters),
    orderBy: { createdAt: "desc" },
    take: MAX_ROWS + 1,
  });
  if (rows.length > MAX_ROWS) {
    // Never a silently truncated export.
    return NextResponse.json(
      { error: `Plus de ${MAX_ROWS} demandes : affinez les filtres.` },
      { status: 413 },
    );
  }
  await writeAuditLog({
    actorId: actor.id,
    action: auditActions.CONTACT_EXPORTED,
    entityType: "ContactSubmission",
    metadata: {
      count: rows.length,
      intent: filters.intent ?? "all",
      status: filters.status ?? "all",
      offer: filters.offer ?? "all",
    },
    ...(await getRequestAuditContext()),
  });

  return new NextResponse(contactsToCsv(rows), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="contacts-${new Date().toISOString().slice(0, 10)}.csv"`,
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
