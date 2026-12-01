import type { ContactSubmission, Prisma } from "@prisma/client";
import { z } from "zod";

import { contactIntents } from "@/lib/constants/contact-form-options";
import { contactStatuses } from "@/lib/contact/labels";

export { contactStatuses, contactStatusLabels, type ContactStatus } from "@/lib/contact/labels";

export const contactStatusSchema = z.enum(contactStatuses);

const filterSchema = z.object({
  intent: z.enum(contactIntents).optional().catch(undefined),
  status: contactStatusSchema.optional().catch(undefined),
});

/** Unknown values are ignored: a filter can only narrow the list. */
export function parseContactFilters(input: { intent?: unknown; status?: unknown }) {
  return filterSchema.parse({
    intent: input.intent || undefined,
    status: input.status || undefined,
  });
}

export function contactWhere(
  filters: ReturnType<typeof parseContactFilters>,
): Prisma.ContactSubmissionWhereInput {
  return {
    ...(filters.intent ? { intent: filters.intent } : {}),
    ...(filters.status ? { status: filters.status } : {}),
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
