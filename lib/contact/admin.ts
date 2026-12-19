import type { ContactSubmission, Prisma } from "@prisma/client";
import { z } from "zod";

import { contactIntents, productOptions } from "@/lib/constants/contact-form-options";
import { contactStatuses } from "@/lib/contact/labels";

import { contactDetailLabels } from "@/lib/contact/labels";

export {
  contactDetailLabels,
  contactStatuses,
  contactStatusLabels,
  type ContactStatus,
} from "@/lib/contact/labels";

export const contactStatusSchema = z.enum(contactStatuses);

const productValues = productOptions.map((option) => option.value) as [
  (typeof productOptions)[number]["value"],
  ...(typeof productOptions)[number]["value"][],
];

const filterSchema = z.object({
  intent: z.enum(contactIntents).optional().catch(undefined),
  status: contactStatusSchema.optional().catch(undefined),
  /** Offer of a product inquiry (details.product). */
  offer: z.enum(productValues).optional().catch(undefined),
});

/** Unknown values are ignored: a filter can only narrow the list. */
export function parseContactFilters(input: { intent?: unknown; status?: unknown; offer?: unknown }) {
  return filterSchema.parse({
    intent: input.intent || undefined,
    status: input.status || undefined,
    // Absent rather than undefined when not requested.
    ...(input.offer ? { offer: input.offer } : {}),
  });
}

/** Admin label of a stored offer value; unknown legacy values are shown as-is. */
export function contactOfferLabel(value: unknown): string | null {
  if (typeof value !== "string" || value === "") {
    return null;
  }
  return productOptions.find((option) => option.value === value)?.label ?? value;
}

/**
 * Readable rows of `details`: French label, offer label, Oui/Non for
 * booleans. Empty values are left out.
 */
export function contactDetailEntries(details: unknown): Array<[string, string]> {
  if (!details || typeof details !== "object" || Array.isArray(details)) {
    return [];
  }
  const entries: Array<[string, string]> = [];
  for (const [key, value] of Object.entries(details as Record<string, unknown>)) {
    const label = contactDetailLabels[key] ?? key;
    let text: string | null;
    if (key === "product") {
      text = contactOfferLabel(value);
    } else if (typeof value === "boolean") {
      text = value ? "Oui" : "Non";
    } else if (value === null || value === undefined) {
      text = null;
    } else if (typeof value === "object") {
      text = JSON.stringify(value);
    } else {
      text = String(value);
    }
    if (text !== null && text !== "") {
      entries.push([label, text]);
    }
  }
  return entries;
}

export function contactWhere(
  filters: ReturnType<typeof parseContactFilters>,
): Prisma.ContactSubmissionWhereInput {
  return {
    ...(filters.intent ? { intent: filters.intent } : {}),
    ...(filters.status ? { status: filters.status } : {}),
    ...(filters.offer ? { details: { path: ["product"], equals: filters.offer } } : {}),
  };
}

/** Quoted CSV cell; a leading formula character is neutralised for spreadsheets. */
export function csvCell(value: unknown): string {
  const text = value === null || value === undefined ? "" : String(value);
  const safe = /^[\s]*[=+\-@]/.test(text) || /^[\t\r\n]/.test(text) ? `'${text}` : text;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function contactsToCsv(rows: readonly ContactSubmission[]): string {
  const header = ["id", "date", "statut", "intention", "langue", "organisation", "contact", "email", "telephone", "details"];
  const lines = rows.map((row) =>
    [
      row.id,
      row.createdAt.toISOString(),
      row.status,
      row.intent,
      row.locale,
      row.organizationName,
      row.contactPerson,
      row.professionalEmail,
      row.phone,
      JSON.stringify(row.details),
    ]
      .map(csvCell)
      .join(","),
  );
  return `﻿${[header.map(csvCell).join(","), ...lines].join("\r\n")}\r\n`;
}
