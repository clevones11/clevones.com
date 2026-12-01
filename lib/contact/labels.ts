/** Dependency-free: safe to import from client components. */
export const contactStatuses = ["NEW", "IN_PROGRESS", "CLOSED"] as const;
export type ContactStatus = (typeof contactStatuses)[number];

export const contactStatusLabels: Record<ContactStatus, string> = {
  NEW: "Nouvelle",
  IN_PROGRESS: "En cours",
  CLOSED: "Clôturée",
};
