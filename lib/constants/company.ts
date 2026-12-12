/**
 * Official public identity of CLEVONE SARL.
 * Single source of truth for legal, contact, and registered-office data
 * shown on the institutional website. Do not add personal data of
 * associates or directors here.
 */

export const company = {
  brandName: "CLEVONES",
  legalName: "CLEVONE SARL",
  legalForm: {
    en: "Limited liability company (multi-member SARL)",
    fr: "Société à responsabilité limitée pluripersonnelle (SARL)",
  },
  rccm: "CD/KIS/RCCM/26-B-00235",
  rccmLabel: "RCCM",
  nationalId: "25-G4701-N10030B/II",
  nationalIdLabel: "ID Nat.",
  incorporationDateIso: "2026-08-17",
  incorporationDateDisplay: "17/08/2026",
  inpp: "00001,70",
  inppLabel: "INPP",
  onem: "060899A26",
  onemLabel: "ONEM",
  duration: {
    fr: "99 ans à compter de l'immatriculation",
    en: "99 years from registration",
  },
  fiscalYear: {
    fr: "du 1er janvier au 31 décembre",
    en: "1 January to 31 December",
  },
  address: {
    number: "N° 05",
    street: "5e Avenue des Musiciens",
    commune: "Commune de Makiso",
    city: "Kisangani",
    provinceFr: "Province de la Tshopo",
    provinceEn: "Tshopo Province",
    region: "Tshopo",
    countryFr: "République Démocratique du Congo",
    countryEn: "Democratic Republic of the Congo",
    countryCode: "CD",
    shortFr: "Kisangani, RDC",
    shortEn: "Kisangani, DRC",
  },
  phone: {
    display: "+243 828 320 130",
    href: "tel:+243828320130",
  },
  email: {
    display: "contact@clevones.com",
    href: "mailto:contact@clevones.com",
  },
  website: "https://clevones.com",
  strategicVision: "Governance Architecture for Territorial Economic Flows",
  strategicVisionFr: "Architecture de gouvernance des flux économiques territoriaux",
} as const;

/** Primary public definition of the company — not a single-activity slogan. */
/** Activity list shared by the company definition and the home subtitle. */
export const companyActivitiesFr =
  "technologie et logiciels, commerce et distribution, logistique, industrie, énergie, médias, éducation, conseil et événementiel" as const;
export const companyActivitiesEn =
  "technology and software, trade and distribution, logistics, industry, energy, media, education, advisory and events" as const;

export const companyDefinitionFr =
  `CLEVONE SARL est une société commerciale congolaise multisectorielle : ${companyActivitiesFr}.` as const;

export const companyDefinitionEn =
  `CLEVONE SARL is a Congolese multi-sector commercial company: ${companyActivitiesEn}.` as const;

/** Brand vs legal entity — the statutes institute no acronym. */
export const companyBrandStatementFr =
  `${company.brandName} est la marque et le nom de domaine exploités par ${company.legalName}.` as const;

export const companyBrandStatementEn =
  `${company.brandName} is the brand and domain name operated by ${company.legalName}.` as const;

/** Visible legal-existence line (footer of every page, contact, about). */
export const companyRegistrationLine =
  `${company.legalName} · ${company.rccmLabel} ${company.rccm} · ${company.nationalIdLabel} ${company.nationalId}` as const;

export const companyStreetLine = `${company.address.number}, ${company.address.street}` as const;

export const companyAddressLinesFr = [
  companyStreetLine,
  company.address.commune,
  `Ville de ${company.address.city}`,
  company.address.provinceFr,
  company.address.countryFr,
] as const;

export const companyAddressLinesEn = [
  companyStreetLine,
  company.address.commune,
  `${company.address.city}`,
  company.address.provinceEn,
  company.address.countryEn,
] as const;

/** One-line registered office (FR / EN). */
export const companyAddressInlineFr = companyAddressLinesFr.join(", ");
export const companyAddressInlineEn = companyAddressLinesEn.join(", ");

/** JSON-LD streetAddress: « N° 05, 5e Avenue des Musiciens, Commune de Makiso ». */
export const companyStreetAddress = `${companyStreetLine}, ${company.address.commune}` as const;

/** The single public promise: security links the three areas of expertise. */
export const companyPromiseFr =
  "Des sites et des applications web sécurisés dès la conception, et une équipe qui protège votre entreprise contre les cyberattaques." as const;
export const companyPromiseEn =
  "Websites and web applications secure by design, and a team that protects your business against cyberattacks." as const;

/**
 * Team experience. Nothing is shown while `years` (or `basis`) is null.
 * The company itself was registered in August 2026: these sentences are about
 * the team, never about the age of CLEVONE SARL.
 */
export type TeamExperience = {
  years: number | null;
  /** Combined experience of the team, or that of its lead expert. */
  basis: "cumulative" | "lead" | null;
};

// À RENSEIGNER par la direction (chiffre exact et vérifiable) :
export const TEAM_EXPERIENCE: TeamExperience = {
  years: null,
  basis: null,
};

export function teamExperienceStatement(
  locale: "fr" | "en",
  { years, basis }: TeamExperience = TEAM_EXPERIENCE,
): string | null {
  if (!years || !basis) {
    return null;
  }
  if (basis === "cumulative") {
    return locale === "fr"
      ? `Une équipe qui cumule plus de ${years} ans d'expérience en sites web, applications et cybersécurité.`
      : `A team with more than ${years} years of combined experience in websites, applications and cybersecurity.`;
  }
  return locale === "fr"
    ? `Une équipe menée par un expert de ${years} ans d'expérience.`
    : `A team led by an expert with ${years} years of experience.`;
}

/**
 * « Notre équipe utilise ses propres applications… » — keep `false` until the
 * Workspace reporting module is in production (master prompt 2).
 */
export const TEAM_USES_OWN_APPS: boolean = false;

/**
 * WhatsApp — main sales channel (free 30-minute diagnostic).
 * Single source for every WhatsApp button: a plain wa.me link, no third-party
 * script or widget, so the CSP stays unchanged.
 */
export const companyWhatsApp = {
  number: "243828320130",
  messages: {
    general: {
      fr: "Bonjour CLEVONE, je souhaite un diagnostic gratuit de 30 minutes pour mon entreprise.",
      en: "Hello CLEVONE, I would like a free 30-minute diagnostic for my business.",
    },
    websites: {
      fr: "Bonjour CLEVONE, je souhaite un diagnostic gratuit de 30 minutes pour un site web.",
      en: "Hello CLEVONE, I would like a free 30-minute diagnostic for a website.",
    },
    customWebApps: {
      fr: "Bonjour CLEVONE, je souhaite un diagnostic gratuit de 30 minutes pour une application web sur mesure.",
      en: "Hello CLEVONE, I would like a free 30-minute diagnostic for a custom web application.",
    },
    cybersecurity: {
      fr: "Bonjour CLEVONE, je souhaite un diagnostic gratuit de 30 minutes sur la cybersécurité de mon organisation.",
      en: "Hello CLEVONE, I would like a free 30-minute diagnostic on my organization's cybersecurity.",
    },
  },
} as const;

export type WhatsAppTopic = keyof typeof companyWhatsApp.messages;

export function whatsAppDiagnosticUrl(
  locale: "fr" | "en",
  topic: WhatsAppTopic = "general",
): string {
  const message = companyWhatsApp.messages[topic][locale];
  return `https://wa.me/${companyWhatsApp.number}?text=${encodeURIComponent(message)}`;
}
