import type { ProductOption } from "@/lib/constants/contact-form-options";

import type {
  HeroContent,
  LocalizedPageContent,
  PageMeta,
  SectionHeadingContent,
  TitledDescription,
} from "./types";

/**
 * The three areas of expertise (positioning of December 2026, DECISIONS.md):
 * websites, custom web applications, cybersecurity — one promise, security.
 *
 * Public essentials only: no price, no team member, no client reference, no
 * certification, no claim that CLEVONE is approved by or compliant with ANCY.
 */
export const expertiseKeys = ["websites", "customWebApps", "cybersecurity"] as const;

export type ExpertiseKey = (typeof expertiseKeys)[number];

export type ExpertisePageContent = {
  meta: PageMeta;
  /** Card on the home and Solutions pages. */
  card: { title: string; audience: string; description: string; cta: string };
  hero: HeroContent;
  audience: SectionHeadingContent & { items: readonly TitledDescription[] };
  /** Sourced context (cybersecurity page only). */
  whyNow?: SectionHeadingContent & {
    paragraphs: readonly string[];
    sourcesLabel: string;
    sources: readonly { label: string; href: string }[];
  };
  services: SectionHeadingContent & { items: readonly TitledDescription[] };
  examples: SectionHeadingContent & { items: readonly TitledDescription[] };
  cta: { title: string; description: string };
  service: { name: string; serviceType: string; audience: string };
  /** Offer preselected in the quote form. */
  offer: ProductOption;
};

/** Text shared by the three pages, the home page and the Solutions page. */
export type ExpertiseSharedContent = {
  audienceLabel: string;
  whatsappCta: string;
  quoteCta: string;
  process: SectionHeadingContent & { steps: readonly TitledDescription[] };
  strengths: SectionHeadingContent;
  applied: SectionHeadingContent & {
    items: readonly string[];
    backups: string;
    /** Shown only when TEAM_USES_OWN_APPS is true. */
    ownApps: string;
  };
};

export const expertiseStrengths = {
  en: [
    {
      title: "A team based in Kisangani",
      description: "We meet you on site and stay reachable after delivery.",
    },
    {
      title: "Tools that fit you",
      description: "We start from the way you work. We are not selling one more software package.",
    },
    {
      title: "Security built in from the design",
      description: "Access, data and updates are considered from day one, not added at the end.",
    },
    {
      title: "Pay in two instalments",
      description: "50% / 50%, in US dollars or Congolese francs.",
    },
  ],
  fr: [
    {
      title: "Une équipe basée à Kisangani",
      description: "Nous vous rencontrons sur place et restons joignables après la livraison.",
    },
    {
      title: "Des outils adaptés à votre activité",
      description: "Nous partons de votre façon de travailler : nous ne vendons pas un logiciel de plus.",
    },
    {
      title: "Sécurité intégrée dès la conception",
      description: "Accès, données et mises à jour sont pensés dès le premier jour, pas ajoutés à la fin.",
    },
    {
      title: "Paiement en deux fois",
      description: "50 % / 50 %, en dollars ou en francs congolais.",
    },
  ],
} as const satisfies LocalizedPageContent<readonly TitledDescription[]>;

/**
 * « Nous appliquons chez nous ce que nous vendons »: only measures present in
 * the code base, in general terms (no version, address, service name or setting).
 */
export const expertiseSharedContent = {
  en: {
    audienceLabel: "For:",
    whatsappCta: "Free diagnostic on WhatsApp",
    quoteCta: "Request a quote",
    process: {
      eyebrow: "How it works",
      title: "Four steps, from first call to long-term support",
      steps: [
        { title: "Free 30-minute diagnostic", description: "We listen to your situation and what you want to improve or protect." },
        { title: "A clear quote", description: "A written quote in US dollars or Congolese francs, with the agreed scope." },
        { title: "Delivery, with regular check-ins", description: "You follow the progress and give your feedback along the way." },
        { title: "Training, then monthly support", description: "We train your team, then provide maintenance and follow-up every month." },
      ],
    },
    strengths: { eyebrow: "Why CLEVONE SARL", title: "Close to you, and serious about security" },
    applied: {
      eyebrow: "Our own practice",
      title: "We apply what we sell",
      description: "The measures we recommend to our clients are the ones we built into our own website.",
      items: [
        "Mandatory two-factor authentication for administration",
        "Browser protections and HTTPS",
        "Client requests recorded, with restricted and logged access",
        "Uploaded files checked",
        "Automatic monitoring of code and dependencies",
      ],
      backups: "Encrypted backups are planned in our go-live procedure.",
      ownApps: "Our team uses its own applications for its daily work.",
    },
  },
  fr: {
    audienceLabel: "Pour :",
    whatsappCta: "Diagnostic gratuit sur WhatsApp",
    quoteCta: "Demander un devis",
    process: {
      eyebrow: "Notre démarche",
      title: "Quatre étapes, du premier appel au suivi dans la durée",
      steps: [
        { title: "Diagnostic gratuit de 30 minutes", description: "Nous écoutons votre situation et ce que vous voulez améliorer ou protéger." },
        { title: "Un devis clair", description: "Un devis écrit, en dollars ou en francs congolais, avec le périmètre convenu." },
        { title: "Réalisation, avec des points réguliers", description: "Vous suivez l'avancement et donnez votre avis à chaque étape." },
        { title: "Formation, puis suivi chaque mois", description: "Nous formons votre équipe, puis assurons la maintenance et le suivi chaque mois." },
      ],
    },
    strengths: { eyebrow: "Pourquoi CLEVONE SARL", title: "Proches de vous, exigeants sur la sécurité" },
    applied: {
      eyebrow: "Notre propre pratique",
      title: "Nous appliquons chez nous ce que nous vendons",
      description: "Les mesures que nous recommandons à nos clients sont celles que nous avons intégrées à notre propre site.",
      items: [
        "Double authentification obligatoire pour l'administration",
        "Protections du navigateur et HTTPS",
        "Demandes des clients enregistrées, à accès réservé et journalisé",
        "Fichiers déposés vérifiés",
        "Surveillance automatique du code et des dépendances",
      ],
      backups: "Les sauvegardes chiffrées sont prévues dans notre procédure de mise en service.",
      ownApps: "Notre équipe utilise ses propres applications pour son travail quotidien.",
    },
  },
} as const satisfies LocalizedPageContent<ExpertiseSharedContent>;

export const websitesPageContent = {
  en: {
    offer: "website",
    meta: {
      title: "Secure professional websites",
      description:
        "A professional website that is secure, hosted and maintained, with on-site support in Kisangani: showcase, bilingual or custom with customer area and mobile money.",
    },
    card: {
      title: "Websites",
      audience: "SMEs, NGOs, schools and firms",
      description:
        "A professional website that is secure, hosted and maintained, with support on site. Showcase, bilingual or custom, with a customer area and mobile money payment.",
      cta: "Explore websites",
    },
    hero: {
      eyebrow: "Websites",
      title: "A professional website: secure, hosted and maintained.",
      subtitle:
        "AI tools can now produce a simple site in minutes. Protecting it, keeping it online and adapting it to your reality is another job: ours.",
      tagline: "With on-site support",
    },
    audience: {
      eyebrow: "Who it is for",
      title: "Organizations that want to be found and trusted",
      items: [
        { title: "SMEs and shops", description: "Present your products and services, and receive requests." },
        { title: "NGOs", description: "Show your work to partners and donors, in French and English." },
        { title: "Schools", description: "Inform families and present enrolment conditions." },
        { title: "Professional firms", description: "Explain your fields of practice and make contact easy." },
      ],
    },
    services: {
      eyebrow: "What we do",
      title: "More than building a site: keeping it safe and alive",
      items: [
        { title: "Showcase website", description: "A clear, fast site that presents your activity and contact details." },
        { title: "Bilingual website", description: "The same content in French and English, properly handled for search engines." },
        { title: "Custom website", description: "With a customer area and mobile money payment, designed around your needs." },
        { title: "Monthly maintenance", description: "Updates, monitoring, small changes and an answer when you need help." },
      ],
    },
    examples: {
      eyebrow: "Examples of use",
      title: "What a website can do for you",
      items: [
        { title: "Receive quote requests", description: "A protected form that sends each request to the right person." },
        { title: "Share documents with clients", description: "A private area, where each client only sees their own files." },
        { title: "Accept mobile money payments", description: "A payment step suited to the way your customers already pay." },
      ],
    },
    cta: {
      title: "Let's talk about your website",
      description: "New site, or an existing one to secure and maintain: start with a free 30-minute diagnostic.",
    },
    service: { name: "Websites", serviceType: "Secure website design, hosting and maintenance", audience: "SMEs, NGOs, schools and firms" },
  },
  fr: {
    offer: "website",
    meta: {
      title: "Sites web professionnels sécurisés",
      description:
        "Un site professionnel sécurisé, hébergé et maintenu, avec un support sur place à Kisangani : vitrine, bilingue ou sur mesure avec espace client et mobile money.",
    },
    card: {
      title: "Sites web",
      audience: "PME, ONG, écoles et cabinets",
      description:
        "Un site professionnel sécurisé, hébergé et maintenu, avec un support sur place. Vitrine, bilingue ou sur mesure, avec espace client et paiement mobile money.",
      cta: "Découvrir les sites web",
    },
    hero: {
      eyebrow: "Sites web",
      title: "Un site professionnel sécurisé, hébergé et maintenu.",
      subtitle:
        "Les outils d'IA produisent désormais un site simple en quelques minutes. Le protéger, le garder en ligne et l'adapter à votre réalité, c'est un autre métier : le nôtre.",
      tagline: "Avec un support sur place",
    },
    audience: {
      eyebrow: "Pour qui",
      title: "Pour les organisations qui veulent être trouvées et inspirer confiance",
      items: [
        { title: "PME et commerces", description: "Présenter vos produits et services, et recevoir des demandes." },
        { title: "ONG", description: "Montrer votre travail à vos partenaires et bailleurs, en français et en anglais." },
        { title: "Écoles", description: "Informer les familles et présenter les conditions d'inscription." },
        { title: "Cabinets", description: "Expliquer vos domaines d'intervention et faciliter la prise de contact." },
      ],
    },
    services: {
      eyebrow: "Ce que nous faisons",
      title: "Plus que créer un site : le garder sûr et vivant",
      items: [
        { title: "Site vitrine", description: "Un site clair et rapide qui présente votre activité et vos coordonnées." },
        { title: "Site bilingue", description: "Le même contenu en français et en anglais, bien compris par les moteurs de recherche." },
        { title: "Site sur mesure", description: "Avec espace client et paiement mobile money, conçu selon vos besoins." },
        { title: "Maintenance mensuelle", description: "Mises à jour, surveillance, petites modifications et une réponse quand vous avez besoin d'aide." },
      ],
    },
    examples: {
      eyebrow: "Exemples d'usage",
      title: "Ce qu'un site peut faire pour vous",
      items: [
        { title: "Recevoir des demandes de devis", description: "Un formulaire protégé qui transmet chaque demande à la bonne personne." },
        { title: "Partager des documents avec vos clients", description: "Un espace privé où chaque client ne voit que ses propres fichiers." },
        { title: "Encaisser par mobile money", description: "Une étape de paiement adaptée à la façon dont vos clients paient déjà." },
      ],
    },
    cta: {
      title: "Parlons de votre site web",
      description: "Nouveau site, ou site existant à sécuriser et à maintenir : commencez par un diagnostic gratuit de 30 minutes.",
    },
    service: { name: "Sites web", serviceType: "Création, hébergement et maintenance de sites web sécurisés", audience: "PME, ONG, écoles et cabinets" },
  },
} as const satisfies LocalizedPageContent<ExpertisePageContent>;

export const customWebAppsPageContent = {
  en: {
    offer: "custom-web-app",
    meta: {
      title: "Custom web applications",
      description:
        "Custom management tools built around the way you work: stock, sales and till, invoices, customers and debts, staff. Usable on a phone, security built in.",
    },
    card: {
      title: "Custom web applications",
      audience: "Businesses, shops, NGOs and institutions",
      description:
        "Management tools built around the way you work: stock, sales, till, invoices, customers, staff. Usable on a phone, even with a weak connection.",
      cta: "Explore applications",
    },
    hero: {
      eyebrow: "Custom web applications",
      title: "Your application, built for your business.",
      subtitle:
        "Stock, sales or till still kept in a notebook or Excel? We build the tool that fits the way you work.",
      tagline: "Usable on a phone, even with a weak connection",
    },
    audience: {
      eyebrow: "Who it is for",
      title: "Teams that have outgrown notebooks and Excel",
      items: [
        { title: "Businesses", description: "Bring scattered information together and know where you stand each day." },
        { title: "Shops", description: "Follow stock, sales and till without recounting everything by hand." },
        { title: "NGOs", description: "Track activities, equipment and spending in one place." },
        { title: "Institutions", description: "Structure files, requests and approvals with clear access rights." },
      ],
    },
    services: {
      eyebrow: "What we do",
      title: "A simple tool your team uses every day",
      items: [
        { title: "Built around your work", description: "We start from what you already do, not from a generic package you must adapt to." },
        { title: "Made for phones", description: "Designed for the phones your team already uses and for unstable networks." },
        { title: "Security built in", description: "Each person has their own access and only sees what concerns them." },
        { title: "Training and maintenance", description: "Your team is trained, then the application is maintained every month." },
      ],
    },
    examples: {
      eyebrow: "Examples",
      title: "What we can build for you",
      items: [
        { title: "Stock and shortage alerts", description: "Know what is in stock and be alerted before an item runs out." },
        { title: "Sales and till", description: "Record every sale and close the till each day." },
        { title: "Invoices and receipts", description: "Issue clear invoices and receipts, and find them again in seconds." },
        { title: "Customers and debts", description: "Follow who owes what, and since when." },
        { title: "Staff", description: "Keep staff records, attendance and roles in one place." },
      ],
    },
    cta: {
      title: "Let's talk about the way you work",
      description: "Tell us what you still track by hand: start with a free 30-minute diagnostic.",
    },
    service: { name: "Custom web applications", serviceType: "Custom web application development", audience: "Businesses, shops, NGOs and institutions" },
  },
  fr: {
    offer: "custom-web-app",
    meta: {
      title: "Applications web sur mesure",
      description:
        "Des outils de gestion faits selon votre façon de travailler : stock, ventes et caisse, factures, clients et dettes, personnel. Sur téléphone, sécurité intégrée.",
    },
    card: {
      title: "Applications web sur mesure",
      audience: "Entreprises, commerces, ONG et institutions",
      description:
        "Des outils de gestion faits selon votre façon de travailler : stock, ventes, caisse, factures, clients, personnel. Sur téléphone, même avec une connexion faible.",
      cta: "Découvrir les applications",
    },
    hero: {
      eyebrow: "Applications web sur mesure",
      title: "Votre application, faite pour votre entreprise.",
      subtitle:
        "Stock, ventes ou caisse encore sur cahier ou Excel ? Nous créons l'outil qui s'adapte à votre façon de travailler.",
      tagline: "Utilisable sur téléphone, même avec une connexion faible",
    },
    audience: {
      eyebrow: "Pour qui",
      title: "Pour les équipes à l'étroit dans leurs cahiers et fichiers Excel",
      items: [
        { title: "Entreprises", description: "Réunir des informations dispersées et savoir chaque jour où vous en êtes." },
        { title: "Commerces", description: "Suivre stock, ventes et caisse sans tout recompter à la main." },
        { title: "ONG", description: "Suivre activités, matériel et dépenses au même endroit." },
        { title: "Institutions", description: "Organiser dossiers, demandes et validations avec des accès clairs." },
      ],
    },
    services: {
      eyebrow: "Ce que nous faisons",
      title: "Un outil simple, utilisé chaque jour par votre équipe",
      items: [
        { title: "Conçu selon votre travail", description: "Nous partons de ce que vous faites déjà, pas d'un logiciel standard auquel vous devriez vous adapter." },
        { title: "Pensé pour le téléphone", description: "Adapté aux téléphones de votre équipe et aux réseaux instables." },
        { title: "Sécurité intégrée", description: "Chaque personne a son propre accès et ne voit que ce qui la concerne." },
        { title: "Formation et maintenance", description: "Votre équipe est formée, puis l'application est maintenue chaque mois." },
      ],
    },
    examples: {
      eyebrow: "Exemples",
      title: "Ce que nous pouvons créer pour vous",
      items: [
        { title: "Stock et alertes de rupture", description: "Savoir ce qui est en stock et être alerté avant qu'un article manque." },
        { title: "Ventes et caisse", description: "Enregistrer chaque vente et clôturer la caisse chaque jour." },
        { title: "Factures et reçus", description: "Émettre des factures et des reçus clairs, et les retrouver en quelques secondes." },
        { title: "Clients et dettes", description: "Suivre qui doit quoi, et depuis quand." },
        { title: "Personnel", description: "Réunir fiches du personnel, présences et rôles au même endroit." },
      ],
    },
    cta: {
      title: "Parlons de votre façon de travailler",
      description: "Dites-nous ce que vous suivez encore à la main : commencez par un diagnostic gratuit de 30 minutes.",
    },
    service: { name: "Applications web sur mesure", serviceType: "Développement d'applications web sur mesure", audience: "Entreprises, commerces, ONG et institutions" },
  },
} as const satisfies LocalizedPageContent<ExpertisePageContent>;

/** Checked on 2026-12-12; the seven orders are drafts, never « in force ». */
const cyberSources = {
  interpol:
    "https://www.interpol.int/News-and-Events/News/2026/INTERPOL-report-finds-AI-linked-to-more-than-half-of-cybercrime-in-africa",
  acp: "https://acp.cd/economie/cybersecurite-un-atelier-de-validation-de-sept-arretes-lance-a-kinshasa/",
  osiris:
    "https://www.osiris.sn/en-rdc-le-cadre-reglementaire-de-la-cybersecurite-entre-dans-une-nouvelle-phase.html",
} as const;

export const cybersecurityPageContent = {
  en: {
    offer: "cybersecurity",
    meta: {
      title: "Cybersecurity for businesses and institutions",
      description:
        "AI scam awareness workshop, security assessment, authorized penetration testing, outsourced security officer and compliance support, from Kisangani.",
    },
    card: {
      title: "Cybersecurity",
      audience: "Banks, microfinance, insurers, businesses and institutions",
      description:
        "A workshop to recognize AI-driven scams and attacks, then security assessment, authorized penetration testing and an outsourced security officer.",
      cta: "Explore cybersecurity",
    },
    hero: {
      eyebrow: "Cybersecurity",
      title: "A trained team is your first protection against cyberattacks.",
      subtitle:
        "Phishing, fake messages, deepfakes, mobile money fraud: we start by teaching your staff to recognize them, then we strengthen your systems.",
      tagline: "First step: the awareness workshop",
    },
    audience: {
      eyebrow: "Who it is for",
      title: "Organizations that handle money or sensitive data",
      items: [
        { title: "Banks and microfinance", description: "Protect transactions, agents and customers from fraud attempts." },
        { title: "Insurers", description: "Protect policyholders' files and claims payments." },
        { title: "Businesses", description: "Secure mailboxes, payments and daily tools." },
        { title: "Institutions", description: "Protect files, access rights and continuity of service." },
      ],
    },
    whyNow: {
      eyebrow: "Why now",
      title: "The framework is being strengthened: get ready",
      paragraphs: [
        "According to INTERPOL's African Cyberthreat Assessment Report 2026, AI plays a part in more than half of the cybercrime cases reported in Africa. Online scams, including mobile money fraud, remain the most frequent.",
        "In the DRC, the national cybersecurity agency (ANCY), created by Ordinance No. 26/033 of 16 May 2026, has control and audit missions. Seven draft ministerial orders were presented on 3 November 2026; as of that date they are drafts.",
      ],
      sourcesLabel: "Sources",
      sources: [
        { label: "INTERPOL — African Cyberthreat Assessment Report 2026", href: cyberSources.interpol },
        { label: "ACP — workshop on seven ministerial orders (in French)", href: cyberSources.acp },
        { label: "Osiris — the DRC framework and ANCY's missions (in French)", href: cyberSources.osiris },
      ],
    },
    services: {
      eyebrow: "What we do",
      title: "From awareness to long-term follow-up",
      items: [
        { title: "Awareness workshop", description: "The starting point: recognize scams and attacks that use AI, with practical cases and simple reflexes." },
        { title: "Security assessment", description: "A clear view of your weak points and the priorities to address." },
        { title: "Penetration testing", description: "Only with your written authorization, within a scope agreed in advance." },
        { title: "Outsourced security officer", description: "A security contact for your organization, without hiring full time." },
        { title: "Compliance support", description: "Organize your rules, documents and practices to prepare for requirements." },
      ],
    },
    examples: {
      eyebrow: "In the workshop",
      title: "The situations your team learns to recognize",
      items: [
        { title: "Phishing", description: "The e-mail or link that imitates a bank, a supplier or a colleague." },
        { title: "Fake messages", description: "The urgent request sent in the name of a manager." },
        { title: "Deepfakes", description: "An imitated voice or video used to obtain a payment or information." },
        { title: "Mobile money fraud", description: "False transfers, code requests and fake agents." },
      ],
    },
    cta: {
      title: "Start with an awareness workshop",
      description: "Let's identify your priorities together in a free 30-minute diagnostic.",
    },
    service: { name: "Cybersecurity", serviceType: "Cybersecurity awareness, assessment and support", audience: "Banks, microfinance, insurers, businesses and institutions" },
  },
  fr: {
    offer: "cybersecurity",
    meta: {
      title: "Cybersécurité pour entreprises et institutions",
      description:
        "Atelier de sensibilisation aux arnaques par IA, diagnostic de sécurité, test d'intrusion autorisé, responsable sécurité externalisé et conformité, à Kisangani.",
    },
    card: {
      title: "Cybersécurité",
      audience: "Banques, microfinances, assurances, entreprises et institutions",
      description:
        "Un atelier pour reconnaître les arnaques et attaques par IA, puis diagnostic de sécurité, test d'intrusion autorisé et responsable sécurité externalisé.",
      cta: "Découvrir la cybersécurité",
    },
    hero: {
      eyebrow: "Cybersécurité",
      title: "Une équipe formée est votre première protection contre les cyberattaques.",
      subtitle:
        "Hameçonnage, faux messages, deepfakes, fraude mobile money : nous apprenons d'abord à votre personnel à les reconnaître, puis nous renforçons vos systèmes.",
      tagline: "Première étape : l'atelier de sensibilisation",
    },
    audience: {
      eyebrow: "Pour qui",
      title: "Pour les organisations qui gèrent de l'argent ou des données sensibles",
      items: [
        { title: "Banques et microfinances", description: "Protéger opérations, agents et clients contre les tentatives de fraude." },
        { title: "Assurances", description: "Protéger les dossiers des assurés et le paiement des sinistres." },
        { title: "Entreprises", description: "Sécuriser messageries, paiements et outils de tous les jours." },
        { title: "Institutions", description: "Protéger les dossiers, les accès et la continuité du service." },
      ],
    },
    whyNow: {
      eyebrow: "Pourquoi maintenant",
      title: "Le cadre se renforce\u00a0: préparez-vous",
      paragraphs: [
        "Selon le rapport 2026 d'INTERPOL sur les cybermenaces en Afrique, l'IA intervient dans plus de la moitié des cas de cybercriminalité signalés sur le continent. Les arnaques en ligne, dont la fraude au mobile money, restent les plus fréquentes.",
        "En RDC, l'Agence nationale de cybersécurité (ANCY), créée par l'ordonnance n° 26/033 du 16 mai 2026, a des missions de contrôle et d'audit. Sept projets d'arrêtés ont été présentés le 3 novembre 2026 ; à cette date, ce sont des projets.",
      ],
      sourcesLabel: "Sources",
      sources: [
        { label: "INTERPOL — African Cyberthreat Assessment Report 2026 (en anglais)", href: cyberSources.interpol },
        { label: "ACP — atelier sur sept arrêtés ministériels", href: cyberSources.acp },
        { label: "Osiris — le cadre en RDC et les missions de l'ANCY", href: cyberSources.osiris },
      ],
    },
    services: {
      eyebrow: "Ce que nous faisons",
      title: "De la sensibilisation au suivi dans la durée",
      items: [
        { title: "Atelier de sensibilisation", description: "Le point de départ : reconnaître les arnaques et attaques par IA, avec des cas pratiques et des réflexes simples." },
        { title: "Diagnostic de sécurité", description: "Une vue claire de vos points faibles et des priorités à traiter." },
        { title: "Test d'intrusion", description: "Sur autorisation écrite uniquement, dans un périmètre convenu à l'avance." },
        { title: "Responsable sécurité externalisé", description: "Un interlocuteur sécurité pour votre organisation, sans recruter à temps plein." },
        { title: "Accompagnement vers la conformité", description: "Organiser vos règles, documents et pratiques pour vous préparer aux exigences." },
      ],
    },
    examples: {
      eyebrow: "Dans l'atelier",
      title: "Les situations que votre équipe apprend à reconnaître",
      items: [
        { title: "Hameçonnage", description: "L'e-mail ou le lien qui imite une banque, un fournisseur ou un collègue." },
        { title: "Faux messages", description: "La demande urgente envoyée au nom d'un responsable." },
        { title: "Deepfakes", description: "Une voix ou une vidéo imitée pour obtenir un paiement ou une information." },
        { title: "Fraude mobile money", description: "Faux transferts, demandes de code et faux agents." },
      ],
    },
    cta: {
      title: "Commencez par un atelier de sensibilisation",
      description: "Identifions ensemble vos priorités lors d'un diagnostic gratuit de 30 minutes.",
    },
    service: { name: "Cybersécurité", serviceType: "Sensibilisation, diagnostic et accompagnement en cybersécurité", audience: "Banques, microfinances, assurances, entreprises et institutions" },
  },
} as const satisfies LocalizedPageContent<ExpertisePageContent>;
