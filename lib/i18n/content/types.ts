/**
 * Shared shell/UI copy loaded by locale.
 * Page-level institutional copy remains in `lib/*-page.ts` until migrated.
 */
import type { PageKey } from "@/lib/i18n/routes";
import type {
  ChallengePageContent,
  ContactPageContent,
  EcosystemPageContent,
  EvidencePageContent,
  FaqPageContent,
  GovernancePageContent,
  HomePageContent,
  InsightsPageContent,
  LegalPageContent,
  MethodologyPageContent,
  PositioningPageContent,
  PrivacyPageContent,
  SolutionsPageContent,
  WhyNowPageContent,
  AboutPageContent,
  ClevoneDmsPageContent,
  ExpertiseKey,
  ExpertisePageContent,
} from "@/lib/i18n/content/pages";

export type ShellNavLabels = {
  /** Primary menu — 5 entries. */
  main: Record<
    Extract<PageKey, "solutions" | "about" | "governance" | "contact"> | "expertises",
    string
  >;
  /** Pages grouped under "Expertises". */
  expertises: Record<ExpertiseKey, string>;
  /** "More" menu. */
  secondary: Record<
    Extract<
      PageKey,
      | "challenge"
      | "positioning"
      | "methodology"
      | "ecosystem"
      | "evidence"
      | "whyNow"
      | "faq"
      | "insights"
    >,
    string
  >;
  legal: Record<Extract<PageKey, "legal" | "privacy">, string>;
  /** Authenticated access — never called "Platform" (D1). */
  access: {
    signIn: string;
    portal: string;
  };
};

export type ShellCta = {
  label: string;
  shortLabel: string;
  href: string;
};

export type ShellContent = {
  skipToContent: string;
  signIn: string;
  languageSwitcherLabel: string;
  languageUnavailable: string;
  allRightsReserved: string;
  footerNavigation: string;
  footerEcosystem: string;
  teamWorkspace: string;
  /** Footer column for Sign-in / Portal (D1: Access, not Platform). */
  footerAccess: string;
  /** Shown when no live authentication or client portal is available. */
  accessComingSoon: string;
  footerSecondary: string;
  footerContact: string;
  primaryNavigationLabel: string;
  mobileNavigationLabel: string;
  secondaryNavigationLabel: string;
  openMenu: string;
  closeMenu: string;
  operationalBadge: string;
  /** External site not online yet (lib/constants/external-sites.ts). */
  comingSoonBadge: string;
  description: string;
  legalDisclaimer: string;
  footerLocation: string;
  /** Full registered office, one line per item (statuts, art. 4). */
  addressLines: readonly string[];
  phoneLabel: string;
  emailLabel: string;
  cta: ShellCta;
  nav: ShellNavLabels;
};

export type LocaleContent = {
  shell: ShellContent;
  pages: {
    home: HomePageContent;
    challenge: ChallengePageContent;
    whyNow: WhyNowPageContent;
    positioning: PositioningPageContent;
    solutions: SolutionsPageContent;
    methodology: MethodologyPageContent;
    governance: GovernancePageContent;
    ecosystem: EcosystemPageContent;
    evidence: EvidencePageContent;
    contact: ContactPageContent;
    faq: FaqPageContent;
    insights: InsightsPageContent;
    legal: LegalPageContent;
    privacy: PrivacyPageContent;
    about: AboutPageContent;
    clevoneDms: ClevoneDmsPageContent;
    websites: ExpertisePageContent;
    customWebApps: ExpertisePageContent;
    cybersecurity: ExpertisePageContent;
  };
};
