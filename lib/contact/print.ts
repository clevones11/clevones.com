import type { ContactSubmission } from "@prisma/client";

import { company } from "@/lib/constants/company";
import {
  contactDetailEntries,
  contactOfferLabel,
  contactStatusLabels,
  type parseContactFilters,
} from "@/lib/contact/admin";

/**
 * Printable version of contact requests (T103). A plain HTML document built
 * for paper: the browser saves it as PDF, nothing is generated server side
 * and no file is attached anywhere. Dependency-free and pure, so the masking
 * can be tested without a database.
 */

/** Rows as selected by the route: e-mail and phone are not even read when masked. */
export type PrintableContact = Pick<
  ContactSubmission,
  "id" | "createdAt" | "status" | "intent" | "locale" | "organizationName" | "contactPerson" | "details"
> &
  Partial<Pick<ContactSubmission, "professionalEmail" | "phone">>;

export const PRINT_MAX_ROWS = 500;

/** Official colours (app/globals.css, --color-navy / --color-gold). */
const NAVY = "#173766";
const GOLD = "#d49d36";
const SYMBOL_SRC = "/brand/official/clevone-sarl-symbol.png";

export function escapeHtml(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** « 19/12/2026 à 13:45 UTC », same time base as the admin pages. */
export function formatPrintDate(date: Date): string {
  const iso = date.toISOString();
  return `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)} à ${iso.slice(11, 16)} UTC`;
}

export function printActorName(actor: { firstName: string; lastName: string; email: string }): string {
  const name = `${actor.firstName} ${actor.lastName}`.trim();
  return name || actor.email;
}

export function confidentialNotice(exportedBy: string, exportedAt: Date): string {
  return `Confidentiel – usage interne – exporté par ${exportedBy} le ${formatPrintDate(exportedAt)}`;
}

type Filters = ReturnType<typeof parseContactFilters>;

export function describeFilters(filters: Filters): string {
  const parts = [
    filters.intent ? `intention : ${filters.intent}` : null,
    filters.status ? `statut : ${contactStatusLabels[filters.status]}` : null,
    filters.offer ? `offre : ${contactOfferLabel(filters.offer)}` : null,
  ].filter(Boolean);
  return parts.length > 0 ? parts.join(" · ") : "aucun filtre";
}

const STYLES = `
:root { color-scheme: light; }
* { box-sizing: border-box; }
html { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
body { margin: 0; padding: 24px; background: #fff; color: #1b2433; font: 11pt/1.45 system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif; }
.entete { display: flex; align-items: center; gap: 14px; padding-bottom: 10px; border-bottom: 3px solid ${GOLD}; }
.entete img { width: 52px; height: 52px; }
.raison { margin: 0; color: ${NAVY}; font-size: 18pt; font-weight: 700; letter-spacing: 0.06em; }
.identite { margin: 2px 0 0; color: #5a6c8a; font-size: 8.5pt; }
.confidentiel { margin: 14px 0 4px; padding: 6px 10px; border-left: 4px solid ${NAVY}; background: #e8edf4; color: ${NAVY}; font-weight: 600; }
.resume { margin: 0 0 16px; color: #5a6c8a; font-size: 9pt; }
.aide { margin: 0 0 16px; padding: 8px 10px; border: 1px dashed ${GOLD}; color: #5a4210; font-size: 9pt; }
.demande { margin: 0 0 14px; padding: 12px 14px; border: 1px solid #c9d2e0; border-top: 3px solid ${NAVY}; break-inside: avoid; page-break-inside: avoid; }
.demande h2 { margin: 0 0 8px; color: ${NAVY}; font-size: 13pt; }
dl { display: grid; grid-template-columns: 34% 1fr; gap: 3px 12px; margin: 0; }
dt { color: #5a6c8a; font-size: 9pt; }
dd { margin: 0; white-space: pre-wrap; overflow-wrap: anywhere; }
.pied { margin-top: 18px; color: #5a6c8a; font-size: 8pt; text-align: center; }
@page { size: A4; margin: 14mm 12mm 18mm; }
@media print {
  body { padding: 0; }
  .ecran { display: none; }
  .pied { position: fixed; bottom: 0; left: 0; right: 0; margin: 0; }
  main { margin-bottom: 12mm; }
}
`;

export function renderContactsPrintHtml(options: {
  rows: readonly PrintableContact[];
  exportedBy: string;
  exportedAt: Date;
  maskContacts: boolean;
  /** Filters of the list, or null for a single request. */
  filters: Filters | null;
}): string {
  const { rows, exportedBy, exportedAt, maskContacts, filters } = options;
  const notice = confidentialNotice(exportedBy, exportedAt);
  const scope = filters ? `Filtres : ${describeFilters(filters)}` : "Fiche d'une demande";
  const coordinates = maskContacts ? "e-mail et téléphone masqués" : "e-mail et téléphone visibles";

  const articles = rows
    .map((row) => {
      const entries: Array<[string, string]> = [
        ["Reçue le", formatPrintDate(row.createdAt)],
        ["Statut", contactStatusLabels[row.status]],
        ["Intention", row.intent],
        ["Langue", row.locale],
        ["Contact", row.contactPerson],
        ...(maskContacts
          ? []
          : ([
              ["E-mail", row.professionalEmail ?? ""],
              ["Téléphone", row.phone || "—"],
            ] as Array<[string, string]>)),
        ...contactDetailEntries(row.details),
      ];
      const list = entries
        .filter(([, value]) => value !== "")
        .map(([label, value]) => `<dt>${escapeHtml(label)}</dt><dd>${escapeHtml(value)}</dd>`)
        .join("");
      return `<article class="demande"><h2>${escapeHtml(row.organizationName)}</h2><dl>${list}</dl></article>`;
    })
    .join("\n");

  return `<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow, noarchive">
<meta name="referrer" content="no-referrer">
<title>Demandes de contact – ${escapeHtml(company.legalName)} – confidentiel</title>
<style>${STYLES}</style>
</head>
<body>
<header class="entete">
<img src="${SYMBOL_SRC}" alt="" width="52" height="52">
<div>
<p class="raison">${escapeHtml(company.legalName)}</p>
<p class="identite">clevones.com · ${escapeHtml(company.rccmLabel)} ${escapeHtml(company.rccm)} · ${escapeHtml(company.nationalIdLabel)} ${escapeHtml(company.nationalId)}</p>
</div>
</header>
<p class="confidentiel">${escapeHtml(notice)}</p>
<p class="resume">${rows.length} demande(s) · ${escapeHtml(scope)} · ${coordinates}</p>
<p class="aide ecran">Pour l'enregistrer en PDF : Ctrl+P (Cmd+P sur Mac), puis la destination « Enregistrer au format PDF ». Document interne : ne le transmettez pas en pièce jointe.</p>
<main>
${articles || '<p>Aucune demande.</p>'}
</main>
<footer class="pied">${escapeHtml(notice)}</footer>
</body>
</html>
`;
}
