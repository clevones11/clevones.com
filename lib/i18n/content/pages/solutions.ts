import {
  domainsFraming,
  interventionDomains,
} from "@/lib/constants/corporate-purpose";
import type {
  CtaContent,
  HeroContent,
  LocalizedPageContent,
  PageMeta,
  SectionHeadingContent,
  TitledDescription,
} from "./types";

export type SolutionsPageContent = {
  meta: PageMeta;
  hero: HeroContent;
  introduction: SectionHeadingContent & { paragraphs: readonly string[] };
  domains: SectionHeadingContent & {
    items: readonly (TitledDescription & { ecosystemLink?: string })[];
  };
  howEngagementWorks: SectionHeadingContent & {
    steps: readonly TitledDescription[];
  };
  cta: CtaContent;
  /** Commercial offers (December 2026 plan): four families, then CLEVONE DMS. */
  offers: SectionHeadingContent & {
    audienceLabel: string;
    items: readonly {
      id: "custom-web-app" | "website" | "cybersecurity" | "schoolops";
      title: string;
      audience: string;
      description: string;
      /** Shown when the offer is not available yet. */
      status?: string;
      href: string;
      cta: string;
    }[];
  };
  featuredProduct: {
    eyebrow: string;
    name: string;
    type: string;
    positioning: string;
    description: string;
    capabilitiesLabel: string;
    functions: readonly string[];
    note: string;
    href: string;
    cta: string;
    quoteHref?: string;
    quoteCta?: string;
  };
};

/**
 * Solutions — Mission #004. Domains of intervention, not a services catalogue.
 * Meta unchanged (SEO freeze).
 */
export const solutionsPageContent = {
  en: {
    meta: {
      title: "Solutions",
      description:
        "CLEVONE SARL's products and services across its nine fields of activity — software, trade, logistics, energy, media, education, advisory and more.",
    },
    hero: {
      eyebrow: "Solutions",
      title: "Products and services for businesses and institutions.",
      subtitle:
        "Custom web applications, websites, cybersecurity, software such as CLEVONE DMS, trade, logistics and advisory — within the fields set by our statutes.",
      tagline: "One company. Nine fields of activity.",
    },
    introduction: {
      eyebrow: "Approach",
      title: "What we offer",
      paragraphs: [
        "CLEVONE SARL develops, sells and operates products and services in the fields set by its corporate purpose.",
        "Regulated activities (transport, energy, some advisory work) are carried out only once the required authorizations or approvals are obtained.",
        "When we coordinate a multi-party initiative, we hold no stake in its execution.",
      ],
    },
    domains: {
      eyebrow: domainsFraming.eyebrow,
      title: domainsFraming.title,
      description: domainsFraming.description,
      items: interventionDomains.map((domain) => ({
        title: domain.title,
        description: domain.regulatoryNote
          ? `${domain.summary.replace(/\.$/, "")}, ${domain.regulatoryNote}.`
          : domain.summary,
        ecosystemLink: domain.ecosystemLink,
      })),
    },
    howEngagementWorks: {
      eyebrow: "Engagement",
      title: "How we work with you",
      steps: [
        {
          title: "Understand the need",
          description: "Your organization, your constraints, what you want to achieve.",
        },
        {
          title: "Propose a solution",
          description: "A product, a service or a coordination mission — with a clear scope and quote.",
        },
        {
          title: "Deliver and follow up",
          description:
            "Deployment, training and support; for coordination missions, documented reporting.",
        },
      ],
    },
    cta: {
      title: "A product or service need?",
      description: "Request a quote, or present a multi-party initiative.",
      actions: [
        { href: "/contact?intent=product", label: "Request a quote" },
        { href: "/contact", label: "Present an initiative", variant: "outline" },
      ],
    },
    offers: {
      eyebrow: "Our offers",
      title: "What CLEVONE SARL offers businesses and organizations",
      description:
        "Four families of offers, built and delivered by our team in Kisangani.",
      audienceLabel: "For",
      items: [
        {
          id: "custom-web-app",
          title: "Custom web applications",
          audience: "SMEs and shops in Kisangani",
          description:
            "Stock and shortage alerts, sales and till, invoices and receipts, customers and debts, staff: the tool that fits the way you work. Free 30-minute diagnostic.",
          href: "/solutions/custom-web-apps",
          cta: "Discover the offer",
        },
        {
          id: "website",
          title: "Websites",
          audience: "SMEs, NGOs, schools and firms",
          description:
            "A showcase website, a bilingual professional website, or a custom website with a customer area and mobile money payment.",
          href: "/contact?intent=product&offer=website",
          cta: "Request a quote",
        },
        {
          id: "cybersecurity",
          title: "Cybersecurity",
          audience: "Banks, microfinance institutions, insurers and large companies",
          description:
            "Staff awareness, security assessment, penetration testing, outsourced security officer and compliance support. The first step: a staff awareness workshop.",
          href: "/contact?intent=product&offer=cybersecurity",
          cta: "Ask about a workshop",
        },
        {
          id: "schoolops",
          title: "CLEVONE SchoolOps",
          audience: "Private schools",
          description:
            "Till, expenses and approvals for private schools. The software is not available yet: we offer a paid diagnostic, then a pilot programme.",
          status: "In preparation — diagnostic and pilot programme for private schools",
          href: "/contact?intent=product&offer=schoolops",
          cta: "Contact us",
        },
      ],
    },
    featuredProduct: {
      eyebrow: "Business software",
      name: "CLEVONE DMS",
      type: "Commercial software / Digital Management System",
      positioning: "Digital Management System for modern businesses",
      description:
        "A Digital Management System covering sales, customers, inventory, suppliers, expenses, revenue, invoices, documents, dashboards, reports, users & permissions, and cloud synchronization.",
      capabilitiesLabel: "Capabilities",
      functions: [
        "Sales",
        "Customers",
        "Inventory",
        "Suppliers",
        "Expenses",
        "Revenue",
        "Invoices",
        "Documents",
        "Dashboards",
        "Reports",
        "Users & Permissions",
        "Cloud Synchronization",
      ],
      note: "Capabilities describe the product scope and roadmap. Contact us to check availability for your organization.",
      href: "/solutions/clevone-dms",
      cta: "Explore CLEVONE DMS",
      quoteHref: "/contact?intent=product",
      quoteCta: "Request a quote",
    },
  },
  fr: {
    meta: {
      title: "Solutions",
      description:
        "Les produits et services de CLEVONE SARL dans ses neuf domaines d'activité — logiciels, commerce, logistique, énergie, médias, éducation, conseil et plus.",
    },
    hero: {
      eyebrow: "Solutions",
      title: "Des produits et services pour les entreprises et les institutions.",
      subtitle:
        "Applications web sur mesure, sites web, cybersécurité, des logiciels comme CLEVONE DMS, du commerce, de la logistique et du conseil — dans les domaines fixés par nos statuts.",
      tagline: "Une société. Neuf domaines d'activité.",
    },
    introduction: {
      eyebrow: "Approche",
      title: "Ce que nous proposons",
      paragraphs: [
        "CLEVONE SARL développe, vend et exploite des produits et services dans les domaines fixés par son objet social.",
        "Les activités réglementées (transport, énergie, certains conseils) ne sont exercées qu'après obtention des autorisations ou agréments requis.",
        "Quand nous coordonnons une initiative multi-acteurs, nous ne sommes pas partie prenante de son exécution.",
      ],
    },
    domains: {
      eyebrow: domainsFraming.eyebrowFr,
      title: domainsFraming.titleFr,
      description: domainsFraming.descriptionFr,
      items: interventionDomains.map((domain) => ({
        title: domain.titleFr,
        description: domain.regulatoryNoteFr
          ? `${domain.summaryFr.replace(/\.$/, "")}, ${domain.regulatoryNoteFr}.`
          : domain.summaryFr,
        ecosystemLink: domain.ecosystemLink,
      })),
    },
    howEngagementWorks: {
      eyebrow: "Engagement",
      title: "Comment nous travaillons avec vous",
      steps: [
        {
          title: "Comprendre le besoin",
          description:
            "Votre organisation, vos contraintes, ce que vous voulez obtenir.",
        },
        {
          title: "Proposer une solution",
          description:
            "Un produit, un service ou une mission de coordination — avec un périmètre et un devis clairs.",
        },
        {
          title: "Livrer et suivre",
          description:
            "Déploiement, formation et accompagnement ; pour les missions de coordination, un reporting documenté.",
        },
      ],
    },
    cta: {
      title: "Un besoin de produit ou de service ?",
      description: "Demandez un devis, ou présentez une initiative multi-acteurs.",
      actions: [
        { href: "/collaboration?intent=product", label: "Demander un devis" },
        { href: "/collaboration", label: "Présenter une initiative", variant: "outline" },
      ],
    },
    offers: {
      eyebrow: "Nos offres",
      title: "Ce que CLEVONE SARL propose aux entreprises et organisations",
      description:
        "Quatre familles d'offres, conçues et livrées par notre équipe à Kisangani.",
      audienceLabel: "Pour",
      items: [
        {
          id: "custom-web-app",
          title: "Applications web sur mesure",
          audience: "PME et commerces de Kisangani",
          description:
            "Stock et alertes de rupture, ventes et caisse, factures et reçus, clients et dettes, personnel : l'outil qui s'adapte à votre façon de travailler. Diagnostic gratuit de 30 minutes.",
          href: "/domaines/applications-sur-mesure",
          cta: "Découvrir l'offre",
        },
        {
          id: "website",
          title: "Sites web",
          audience: "PME, ONG, écoles et cabinets",
          description:
            "Site vitrine, site professionnel bilingue, ou site sur mesure avec espace client et paiement mobile money.",
          href: "/collaboration?intent=product&offer=website",
          cta: "Demander un devis",
        },
        {
          id: "cybersecurity",
          title: "Cybersécurité",
          audience: "Banques, microfinances, assurances et grandes entreprises",
          description:
            "Sensibilisation du personnel, diagnostic de sécurité, test d'intrusion, responsable sécurité externalisé et mise en conformité. Première étape : un atelier de sensibilisation.",
          href: "/collaboration?intent=product&offer=cybersecurity",
          cta: "Demander un atelier",
        },
        {
          id: "schoolops",
          title: "CLEVONE SchoolOps",
          audience: "Écoles privées",
          description:
            "Caisse, dépenses et validations pour les écoles privées. Le logiciel n'est pas encore disponible : nous proposons un diagnostic payant, puis un programme pilote.",
          status: "En préparation — diagnostic et programme pilote pour les écoles privées",
          href: "/collaboration?intent=product&offer=schoolops",
          cta: "Nous contacter",
        },
      ],
    },
    featuredProduct: {
      eyebrow: "Progiciel",
      name: "CLEVONE DMS",
      type: "Progiciel de gestion numérique",
      positioning: "Progiciel de gestion numérique pour les entreprises modernes",
      description:
        "Un progiciel de gestion numérique couvrant ventes, clients, stocks, fournisseurs, dépenses, recettes, factures, documents, tableaux de bord, rapports, utilisateurs et permissions, et synchronisation cloud.",
      capabilitiesLabel: "Capacités",
      functions: [
        "Ventes",
        "Clients",
        "Stocks",
        "Fournisseurs",
        "Dépenses",
        "Recettes",
        "Factures",
        "Documents",
        "Tableaux de bord",
        "Rapports",
        "Utilisateurs et permissions",
        "Synchronisation cloud",
      ],
      note: "Les fonctions présentées décrivent le périmètre du produit et sa feuille de route. Contactez-nous pour connaître sa disponibilité pour votre organisation.",
      href: "/domaines/clevone-dms",
      cta: "Découvrir CLEVONE DMS",
      quoteHref: "/collaboration?intent=product",
      quoteCta: "Demander un devis",
    },
  },
} as const satisfies LocalizedPageContent<SolutionsPageContent>;
