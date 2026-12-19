import Link from "next/link";
import { notFound } from "next/navigation";

import { DeleteContactForm, StatusForm } from "@/app/admin/contacts/[id]/forms";
import { PrintForm } from "@/app/admin/contacts/print-form";
import { auditActions, writeAuditLog } from "@/lib/admin/audit";
import { getRequestAuditContext } from "@/lib/auth/request-context";
import { requireAdmin } from "@/lib/auth/require-admin";
import { adminRoutes } from "@/lib/auth/routes";
import { contactDetailEntries, contactStatusLabels } from "@/lib/contact/admin";
import { prisma } from "@/lib/db/prisma";
import { createPageMetadata } from "@/lib/metadata";

export const metadata = createPageMetadata({
  title: "Demande de contact",
  description: "Détail d'une demande de contact.",
  path: "/admin/contacts",
  robots: { index: false, follow: false },
});

const section = "rounded-sm border border-border-subtle bg-surface-elevated p-5";

export default async function AdminContactPage({ params }: { params: Promise<{ id: string }> }) {
  const actor = await requireAdmin();
  const { id } = await params;
  const row = await prisma.contactSubmission.findUnique({ where: { id } });
  if (!row) {
    notFound();
  }
  await writeAuditLog({
    actorId: actor.id,
    action: auditActions.CONTACT_VIEWED,
    entityType: "ContactSubmission",
    entityId: row.id,
    metadata: { intent: row.intent },
    ...(await getRequestAuditContext()),
  });

  const entries: Array<[string, unknown]> = [
    ["Reçue le", `${row.createdAt.toISOString().slice(0, 16).replace("T", " ")} UTC`],
    ["Intention", row.intent],
    ["Langue", row.locale],
    ["Contact", row.contactPerson],
    ["E-mail", row.professionalEmail],
    ["Téléphone", row.phone ?? "—"],
    ...contactDetailEntries(row.details),
  ];

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-10 sm:px-6">
      <div>
        <Link href={adminRoutes.contacts} prefetch={false} className="text-xs text-gold-muted">
          Retour aux demandes
        </Link>
        <h1 className="mt-2 font-heading text-2xl font-semibold text-white">{row.organizationName}</h1>
        <p className="mt-1 text-sm text-gold-muted">{contactStatusLabels[row.status]}</p>
      </div>
      <PrintForm id={row.id} />
      <section className={section}>
        <dl className="space-y-3 text-sm">
          {entries
            .filter(([, value]) => value !== "" && value !== null)
            .map(([label, value]) => (
              <div key={label}>
                <dt className="text-xs text-gray-muted">{label}</dt>
                <dd className="whitespace-pre-wrap break-words text-white">{String(value)}</dd>
              </div>
            ))}
        </dl>
      </section>
      <section className={section}>
        <h2 className="mb-4 text-sm font-semibold text-white">Statut</h2>
        <StatusForm id={row.id} status={row.status} />
      </section>
      <section className={section}>
        <h2 className="mb-4 text-sm font-semibold text-white">Supprimer définitivement</h2>
        <DeleteContactForm id={row.id} />
      </section>
    </div>
  );
}
