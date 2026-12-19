/** Dependency-free: safe to import from client components. */
export const contactStatuses = ["NEW", "IN_PROGRESS", "CLOSED"] as const;
export type ContactStatus = (typeof contactStatuses)[number];

export const contactStatusLabels: Record<ContactStatus, string> = {
  NEW: "Nouvelle",
  IN_PROGRESS: "En cours",
  CLOSED: "Clôturée",
};

/**
 * French labels of the keys stored in `ContactSubmission.details`, for the
 * admin pages. An unknown (legacy) key is shown as-is.
 */
export const contactDetailLabels: Record<string, string> = {
  product: "Offre concernée",
  need: "Besoin",
  location: "Localisation",
  estimatedUsers: "Utilisateurs estimés",
  privacyConsent: "Consentement confidentialité",
  legalStatus: "Statut juridique",
  country: "Pays",
  website: "Site web",
  actorType: "Type d'acteur",
  actorTypeOther: "Type d'acteur (précision)",
  initiativeTitle: "Titre de l'initiative",
  initiativeStage: "Stade de l'initiative",
  shortDescription: "Description courte",
  territoryConcerned: "Territoire concerné",
  availableDocumentation: "Documentation disponible",
  complianceStatus: "Situation de conformité",
  expectedCollaborationType: "Type de collaboration attendu",
  complianceConfirmation: "Confirmation de gouvernance",
};
