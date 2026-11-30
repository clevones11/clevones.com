import { NextResponse } from "next/server";
import { assertSameOriginMutation } from "@/lib/http/same-origin";

import { auditActions, writeAuditLog } from "@/lib/admin/audit";
import { trackAnalyticsEvent } from "@/lib/analytics/track";
import { getRequestAuditContext } from "@/lib/auth/request-context";
import { getOptionalPortalActor } from "@/lib/auth/require-portal";
import { uploadDocument } from "@/lib/documents/service";
import { checkUploadedFile, sanitizeFileName, UPLOAD_REFUSED } from "@/lib/security/file-type";

export const runtime = "nodejs";

const MULTIPART_OVERHEAD = 64 * 1024;
const MAX_BYTES = 10 * 1024 * 1024;

export async function POST(request: Request) {
  const sameOrigin = assertSameOriginMutation(request);
  if (!sameOrigin.ok) {
    return sameOrigin.response;
  }

  const actor = await getOptionalPortalActor();
  if (!actor) {
    return NextResponse.json({ error: "Non authentifié." }, { status: 401 });
  }

  // Refuse oversized bodies before buffering them.
  if (Number(request.headers.get("content-length") ?? 0) > MAX_BYTES + MULTIPART_OVERHEAD) {
    return NextResponse.json({ error: "Taille de fichier invalide." }, { status: 413 });
  }

  const form = await request.formData();
  const title = String(form.get("title") || "").trim();
  const description = String(form.get("description") || "").trim();
  const category = String(form.get("category") || "OTHER");
  const accessLevel = String(form.get("accessLevel") || "PRIVATE");
  const file = form.get("file");

  if (!title || !(file instanceof File)) {
    return NextResponse.json({ error: "Titre et fichier requis." }, { status: 400 });
  }
  if (file.size <= 0 || file.size > MAX_BYTES) {
    return NextResponse.json({ error: "Taille de fichier invalide." }, { status: 400 });
  }

  const allowedCategories = new Set(["CONTRACT", "DELIVERABLE", "EVIDENCE", "OTHER"]);
  const allowedAccess = new Set(["PRIVATE", "INTERNAL", "RESTRICTED"]);
  if (!allowedCategories.has(category) || !allowedAccess.has(accessLevel)) {
    return NextResponse.json({ error: "Métadonnées invalides." }, { status: 400 });
  }

  const bytes = Buffer.from(await file.arrayBuffer());
  const checked = checkUploadedFile({
    bytes,
    fileName: file.name,
    declaredType: file.type,
    maxBytes: MAX_BYTES,
  });
  if (!checked.ok) {
    return NextResponse.json({ error: UPLOAD_REFUSED }, { status: 415 });
  }
  const document = await uploadDocument({
    title,
    description,
    category: category as "CONTRACT" | "DELIVERABLE" | "EVIDENCE" | "OTHER",
    accessLevel: accessLevel as "PRIVATE" | "INTERNAL" | "RESTRICTED",
    fileName: sanitizeFileName(file.name, "document"),
    mimeType: checked.mime,
    bytes,
    ownerId: actor.id,
    uploadedById: actor.id,
  });

  const ctx = await getRequestAuditContext();
  await writeAuditLog({
    actorId: actor.id,
    action: auditActions.DOCUMENT_UPLOADED,
    entityType: "Document",
    entityId: document.id,
    metadata: {
      category: document.category,
      accessLevel: document.accessLevel,
      sizeBytes: document.sizeBytes,
    },
    ...ctx,
  });
  await trackAnalyticsEvent({
    name: "DOCUMENT_UPLOAD",
    path: "/portal",
    label: document.category,
    actorId: actor.id,
  });

  return NextResponse.json({ id: document.id });
}
