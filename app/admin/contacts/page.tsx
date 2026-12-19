import Link from "next/link";

import {
  contactOfferLabel,
  contactStatuses,
  contactStatusLabels,
  contactWhere,
  parseContactFilters,
} from "@/lib/contact/admin";
import { PrintForm } from "@/app/admin/contacts/print-form";
import { contactIntents, productOptions } from "@/lib/constants/contact-form-options";
import { requireAdmin } from "@/lib/auth/require-admin";
import { adminRoutes } from "@/lib/auth/routes";
import { prisma } from "@/lib/db/prisma";
import { createPageMetadata } from "@/lib/metadata";

export const metadata = createPageMetadata({
  title: "Demandes de contact",
  description: "Demandes reçues par le formulaire de contact.",
  path: "/admin/contacts",
  robots: { index: false, follow: false },
});

const PAGE_SIZE = 50;
const field = "rounded-sm border border-border-subtle bg-surface px-3 py-2 text-sm text-white";
const button = "rounded-sm border border-gold/40 px-3 py-2 text-xs text-gold";

export default async function AdminContactsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireAdmin();
  const params = await searchParams;
  const filters = parseContactFilters(params);
  const where = contactWhere(filters);
  const page = Math.min(1000, Math.max(1, Number.parseInt(String(params.page ?? "1"), 10) || 1));
  const [rows, total] = await Promise.all([
    prisma.contactSubmission.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: { id: true, createdAt: true, intent: true, status: true, locale: true, organizationName: true, contactPerson: true, details: true },
    }),
    prisma.contactSubmission.count({ where }),
  ]);
  const query = (target: number) =>
    `${adminRoutes.contacts}?${new URLSearchParams({ ...(filters.intent ? { intent: filters.intent } : {}), ...(filters.status ? { status: filters.status } : {}), ...(filters.offer ? { offer: filters.offer } : {}), page: String(target) })}`;

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6 px-4 py-10 sm:px-6">
      <div>
        <h1 className="font-heading text-2xl font-semibold text-white">Demandes de contact</h1>
        <p className="mt-2 text-sm text-gray-muted">{total} demande(s)</p>
      </div>

      <form method="get" className="flex flex-wrap items-end gap-3" aria-label="Filtres">
        <select name="intent" aria-label="Intention" defaultValue={filters.intent ?? ""} className={field}>
          <option value="">Toutes les intentions</option>
          {contactIntents.map((intent) => (
            <option key={intent} value={intent}>
              {intent}
            </option>
          ))}
        </select>
        <select name="status" aria-label="Statut" defaultValue={filters.status ?? ""} className={field}>
          <option value="">Tous les statuts</option>
          {contactStatuses.map((status) => (
            <option key={status} value={status}>
              {contactStatusLabels[status]}
            </option>
          ))}
        </select>
        <select name="offer" aria-label="Offre" defaultValue={filters.offer ?? ""} className={field}>
          <option value="">Toutes les offres</option>
          {productOptions.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        <button type="submit" className={button}>
          Filtrer
        </button>
      </form>

      <form method="post" action="/api/admin/contacts/export">
        <input type="hidden" name="intent" value={filters.intent ?? ""} />
        <input type="hidden" name="status" value={filters.status ?? ""} />
        <input type="hidden" name="offer" value={filters.offer ?? ""} />
        <button type="submit" className={button}>
          Exporter en CSV
        </button>
      </form>

      <PrintForm filters={filters} />

      <section className="rounded-sm border border-border-subtle bg-surface-elevated p-5">
        {rows.length === 0 ? (
          <p className="text-sm text-gray-muted">Aucune demande.</p>
        ) : (
          <ul className="divide-y divide-border-subtle">
            {rows.map((row) => {
              const offer =
                row.details && typeof row.details === "object" && !Array.isArray(row.details)
                  ? contactOfferLabel((row.details as Record<string, unknown>).product)
                  : null;
              return (
              <li key={row.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div>
                  <p className="text-sm text-white">
                    <Link href={`${adminRoutes.contacts}/${row.id}`} prefetch={false} className="underline underline-offset-2">
                      {row.organizationName}
                    </Link>{" "}
                    <span className="text-xs text-gray-muted">{row.contactPerson}</span>
                  </p>
                  <p className="text-xs text-gray-muted">
                    {row.createdAt.toISOString().slice(0, 16).replace("T", " ")} UTC · {row.intent}
                    {offer ? ` · ${offer}` : ""} · {row.locale}
                  </p>
                </div>
                <span className="text-xs text-gold-muted">{contactStatusLabels[row.status]}</span>
              </li>
              );
            })}
          </ul>
        )}
      </section>

      <nav className="flex gap-4 text-xs text-gold-muted" aria-label="Pages">
        {page > 1 ? (
          <Link href={query(page - 1)} prefetch={false}>
            Page précédente
          </Link>
        ) : null}
        {page * PAGE_SIZE < total ? (
          <Link href={query(page + 1)} prefetch={false}>
            Page suivante
          </Link>
        ) : null}
      </nav>
    </div>
  );
}
