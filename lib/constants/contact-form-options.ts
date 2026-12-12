/**
 * Domain options for the institutional contact / initiative form.
 * Dependency-free: safe to import from validation schemas and UI modules.
 */
export const actorTypes = [
  { value: "institution", label: "Institution" },
  { value: "investor", label: "Investor" },
  { value: "structured-logistics", label: "Structured logistics actor" },
  { value: "strategic-partner", label: "Strategic partner" },
  { value: "academic-research", label: "Academic / research actor" },
  { value: "business-customer", label: "Business customer" },
  { value: "other", label: "Other" },
] as const;

export const initiativeStages = [
  { value: "concept", label: "Concept" },
  { value: "documented-initiative", label: "Documented initiative" },
  { value: "institutional-discussion", label: "Institutional discussion" },
  { value: "investment-preparation", label: "Investment preparation" },
  { value: "governance-support-required", label: "Governance support required" },
] as const;

/** Contact intents. `product` is the short customer path; the others are governance intents. */
export const governanceIntents = ["collaboration", "initiative", "eligibility"] as const;
export const contactIntents = ["product", ...governanceIntents] as const;

/**
 * Offers selectable in the product inquiry / quote path ("Offre concernée").
 * Values are stored in ContactSubmission.details.product (JSON, not an enum):
 * existing values stay valid, new ones are additive.
 */
export const productOptions = [
  { value: "website", label: "Site web" },
  { value: "custom-web-app", label: "Application web sur mesure" },
  { value: "cybersecurity", label: "Cybersécurité" },
  { value: "clevone-dms", label: "CLEVONE DMS" },
  { value: "schoolops", label: "CLEVONE SchoolOps (écoles)" },
  { value: "other-solution", label: "Autre" },
] as const;

/** `?offer=` on the contact page preselects an offer; unknown values are ignored. */
export function resolveProductOffer(value: string | undefined): ProductOption | undefined {
  return productOptions.find((option) => option.value === value)?.value;
}

export const productNeedMaxLength = 1500;

export type ContactIntentValue = (typeof contactIntents)[number];
export type GovernanceIntent = (typeof governanceIntents)[number];
export type ProductOption = (typeof productOptions)[number]["value"];
export type ActorType = (typeof actorTypes)[number]["value"];
export type InitiativeStage = (typeof initiativeStages)[number]["value"];
