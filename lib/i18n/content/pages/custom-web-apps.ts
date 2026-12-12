import type {
  HeroContent,
  LocalizedPageContent,
  PageMeta,
  SectionHeadingContent,
  TitledDescription,
} from "./types";

/**
 * Applications web sur mesure — main offer (commercial plan adopted on
 * 7 December 2026). Public essentials only: no price, no team member, no
 * client reference, no certification or regulatory claim.
 */
export type CustomWebAppsPageContent = {
  meta: PageMeta;
  hero: HeroContent & { whatsappCta: string; quoteCta: string; quoteHref: string };
  problem: SectionHeadingContent & { paragraphs: readonly string[] };
  examples: SectionHeadingContent & { items: readonly TitledDescription[] };
  process: SectionHeadingContent & { steps: readonly TitledDescription[] };
  strengths: SectionHeadingContent & { items: readonly TitledDescription[]; security: string };
  cta: { title: string; description: string; whatsappCta: string; quoteCta: string; quoteHref: string };
  service: { name: string; serviceType: string; audience: string };
};

export const customWebAppsPageContent = {
  en: {
    meta: {
      title: "Custom web applications",
      description:
        "Custom web applications for SMEs and shops in Kisangani: stock, sales and till, invoices, customers and debts, staff. Free 30-minute diagnostic on WhatsApp.",
    },
    hero: {
      eyebrow: "Custom web applications",
      title: "Your application, built for your business.",
      subtitle:
        "Stock, sales or till still kept in a notebook or Excel? We build the tool that fits the way you work.",
      tagline: "For SMEs and shops in Kisangani",
      whatsappCta: "Free diagnostic on WhatsApp",
      quoteCta: "Request a quote",
      quoteHref: "/contact?intent=product&offer=custom-web-app",
    },
    problem: {
      eyebrow: "The problem",
      title: "Notebooks and Excel files reach their limits",
      paragraphs: [
        "A notebook gets lost or damaged. An Excel file is copied into several versions. Nobody knows for sure how much stock is left, what was sold today or which customer still owes money.",
        "We start from the way your business already works and build a simple tool your team uses every day — not a generic package you have to adapt to.",
      ],
    },
    examples: {
      eyebrow: "Examples",
      title: "What we can build for you",
      items: [
        { title: "Stock and shortage alerts", description: "Know what is in stock and be alerted before an item runs out." },
        { title: "Sales and till", description: "Record every sale and close the till each day without recounting by hand." },
        { title: "Invoices and receipts", description: "Issue clear invoices and receipts, and find them again in seconds." },
        { title: "Customers and debts", description: "Follow who owes what, and since when." },
        { title: "Staff", description: "Keep staff records, attendance and roles in one place." },
      ],
    },
    process: {
      eyebrow: "How it works",
      title: "Four steps, from first call to daily use",
      steps: [
        { title: "Free 30-minute diagnostic", description: "We listen to how you work today and what you want to improve." },
        { title: "A clear quote", description: "A written quote in US dollars or Congolese francs, with the agreed scope." },
        { title: "Development, with regular check-ins", description: "You see the application take shape and give your feedback along the way." },
        { title: "Training, then monthly maintenance", description: "We train your team, then maintain the application every month." },
      ],
    },
    strengths: {
      eyebrow: "Why CLEVONE SARL",
      title: "Built close to you",
      items: [
        { title: "A team based in Kisangani", description: "We meet you on site and understand local working conditions." },
        { title: "Works on a phone, even with a weak connection", description: "Designed for the phones your team already uses and for unstable networks." },
        { title: "Pay in two instalments", description: "50% when you order, 50% on delivery." },
      ],
      security: "Security built in from the design of every application.",
    },
    cta: {
      title: "Let's talk about your business",
      description:
        "Start with a free 30-minute diagnostic on WhatsApp, or send us your request and we will reply with a quote.",
      whatsappCta: "Free diagnostic on WhatsApp",
      quoteCta: "Request a quote",
      quoteHref: "/contact?intent=product&offer=custom-web-app",
    },
    service: {
      name: "Custom web applications",
      serviceType: "Custom web application development",
      audience: "SMEs and shops",
    },
  },
  fr: {
    meta: {
      title: "Applications web sur mesure",
      description:
        "Applications web sur mesure pour les PME et commerces de Kisangani : stock, ventes et caisse, factures, clients et dettes, personnel. Diagnostic gratuit de 30 minutes sur WhatsApp.",
    },
    hero: {
      eyebrow: "Applications web sur mesure",
      title: "Votre application, faite pour votre entreprise.",
      subtitle:
        "Stock, ventes ou caisse encore sur cahier ou Excel ? Nous créons l'outil qui s'adapte à votre façon de travailler.",
      tagline: "Pour les PME et commerces de Kisangani",
      whatsappCta: "Diagnostic gratuit sur WhatsApp",
      quoteCta: "Demander un devis",
      quoteHref: "/collaboration?intent=product&offer=custom-web-app",
    },
    problem: {
      eyebrow: "Le constat",
      title: "Cahiers et fichiers Excel ont leurs limites",
      paragraphs: [
        "Un cahier se perd ou s'abîme. Un fichier Excel est copié en plusieurs versions. Personne ne sait vraiment combien il reste en stock, ce qui a été vendu aujourd'hui ni quel client doit encore de l'argent.",
        "Nous partons de la façon dont votre entreprise travaille déjà pour créer un outil simple, utilisé chaque jour par votre équipe — et non un logiciel standard auquel vous devriez vous adapter.",
      ],
    },
    examples: {
      eyebrow: "Exemples",
      title: "Ce que nous pouvons créer pour vous",
      items: [
        { title: "Stock et alertes de rupture", description: "Savoir ce qui est en stock et être alerté avant qu'un article manque." },
        { title: "Ventes et caisse", description: "Enregistrer chaque vente et clôturer la caisse chaque jour sans tout recompter à la main." },
        { title: "Factures et reçus", description: "Émettre des factures et des reçus clairs, et les retrouver en quelques secondes." },
        { title: "Clients et dettes", description: "Suivre qui doit quoi, et depuis quand." },
        { title: "Personnel", description: "Réunir fiches du personnel, présences et rôles au même endroit." },
      ],
    },
    process: {
      eyebrow: "Notre démarche",
      title: "Quatre étapes, du premier appel à l'usage quotidien",
      steps: [
        { title: "Diagnostic gratuit de 30 minutes", description: "Nous écoutons comment vous travaillez aujourd'hui et ce que vous voulez améliorer." },
        { title: "Un devis clair", description: "Un devis écrit, en dollars ou en francs congolais, avec le périmètre convenu." },
        { title: "Création, avec des points réguliers", description: "Vous voyez l'application prendre forme et donnez votre avis à chaque étape." },
        { title: "Formation, puis maintenance chaque mois", description: "Nous formons votre équipe, puis assurons la maintenance de l'application chaque mois." },
      ],
    },
    strengths: {
      eyebrow: "Pourquoi CLEVONE SARL",
      title: "Une équipe proche de vous",
      items: [
        { title: "Une équipe basée à Kisangani", description: "Nous vous rencontrons sur place et connaissons les conditions de travail locales." },
        { title: "Utilisable sur téléphone, même avec une connexion faible", description: "Pensée pour les téléphones de votre équipe et pour les réseaux instables." },
        { title: "Paiement en deux fois", description: "50 % à la commande, 50 % à la livraison." },
      ],
      security: "Sécurité intégrée dès la conception de chaque application.",
    },
    cta: {
      title: "Parlons de votre entreprise",
      description:
        "Commencez par un diagnostic gratuit de 30 minutes sur WhatsApp, ou envoyez-nous votre demande : nous vous répondons avec un devis.",
      whatsappCta: "Diagnostic gratuit sur WhatsApp",
      quoteCta: "Demander un devis",
      quoteHref: "/collaboration?intent=product&offer=custom-web-app",
    },
    service: {
      name: "Applications web sur mesure",
      serviceType: "Développement d'applications web sur mesure",
      audience: "PME et commerces",
    },
  },
} as const satisfies LocalizedPageContent<CustomWebAppsPageContent>;
