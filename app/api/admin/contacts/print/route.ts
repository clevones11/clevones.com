import { NextResponse } from "next/server";

import { auditActions, writeAuditLog } from "@/lib/admin/audit";
import { getRequestAuditContext } from "@/lib/auth/request-context";
import { getOptionalAdminActor } from "@/lib/auth/require-admin";
import { adminRoutes } from "@/lib/auth/routes";
import { isStepUpFresh } from "@/lib/auth/step-up";
import { contactWhere, parseContactFilters } from "@/lib/contact/admin";
import { PRINT_MAX_ROWS, printActorName, renderContactsPrintHtml } from "@/lib/contact/print";
import { prisma } from "@/lib/db/prisma";
import { assertSameOriginMutation } from "@/lib/http/same-origin";

export const runtime = "nodejs";

const ID_PATTERN = /^[a-z0-9]{1,64}$/i;

const baseSelect = {
  id: true,
  createdAt: true,
  status: true,
  intent: true,
  locale: true,
  organizationName: true,
  contactPerson: true,
  details: true,
} as const;

/**
 * Printable version of one request or of the filtered list (T103). Same
 * protections as the CSV export: admin with MFA, fresh step-up, same-origin
 * form post, no-store, plus noindex and an audit entry.
 */
export async function POST(request: Request) {
  const sameOrigin = assertSameOriginMutation(request);
  if (!sameOrigin.ok) {
    return sameOrigin.response;
  }
  const actor = await getOptionalAdminActor();
  if (!actor) {
    return NextResponse.json({ error: "Non authentifié." }, { status: 401 });
  }

  const form = await request.formData();
  const rawId = form.get("id");
  const id = typeof rawId === "string" && rawId !== "" ? rawId : null;
  if (id !== null && !ID_PATTERN.test(id)) {
    return NextResponse.json({ error: "Identifiant invalide." }, { status: 400 });
  }
  if (!isStepUpFresh(actor.mfaVerifiedAt)) {
    const back = id ? `${adminRoutes.contacts}/${id}` : adminRoutes.contacts;
    return new NextResponse(null, {
      status: 303,
      headers: { Location: `${adminRoutes.stepUp}?next=${encodeURIComponent(back)}` },
    });
  }

  // Checked by default on both forms: coordinates are shown only on request.
  const maskContacts = form.get("masquer") === "1";
  // Masked coordinates are not even read from the database.
  const select = maskContacts ? baseSelect : { ...baseSelect, professionalEmail: true, phone: true };
  const filters = id
    ? null
    : parseContactFilters({ intent: form.get("intent"), status: form.get("status"), offer: form.get("offer") });

  const rows = id
    ? await prisma.contactSubmission.findMany({ where: { id }, select, take: 1 })
    : await prisma.contactSubmission.findMany({
        where: contactWhere(filters!),
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        select,
        take: PRINT_MAX_ROWS + 1,
      });
  if (id && rows.length === 0) {
    return NextResponse.json({ error: "Demande introuvable." }, { status: 404 });
  }
  if (rows.length > PRINT_MAX_ROWS) {
    // Never a silently truncated printout.
    return NextResponse.json(
      { error: `Plus de ${PRINT_MAX_ROWS} demandes : affinez les filtres.` },
      { status: 413 },
    );
  }

  const exportedAt = new Date();
  await writeAuditLog({
    actorId: actor.id,
    action: auditActions.CONTACT_PRINTED,
    entityType: "ContactSubmission",
    entityId: id,
    metadata: {
      format: "print",
      count: rows.length,
      scope: id ? "single" : "list",
      intent: filters?.intent ?? "all",
      status: filters?.status ?? "all",
      offer: filters?.offer ?? "all",
      contactsMasked: maskContacts,
    },
    ...(await getRequestAuditContext()),
  });

  const html = renderContactsPrintHtml({
    rows,
    exportedBy: printActorName(actor),
    exportedAt,
    maskContacts,
    filters,
  });
  return new NextResponse(html, {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store, max-age=0",
      "X-Robots-Tag": "noindex, nofollow, noarchive",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
    },
  });
}
