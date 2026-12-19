import type {
  CtaContent,
  HeroContent,
  LocalizedPageContent,
  PageMeta,
  SectionHeadingContent,
  TitledDescription,
} from "./types";

export type EcosystemEntityContent = {
  name: string;
  /** Omitted while the entity has no live site: name and description only, no link. */
  domain?: string;
  href?: string;
  role: string;
  description: string;
  operational: boolean;
  /** Temporarily withheld from public lists pending legal validation. */
  hidden?: boolean;
  central?: boolean;
  internal?: boolean;
};

export type PlatformFlowStep = {
  title: string;
  description: string;
};

export type EcosystemPageContent = {
  meta: PageMeta;
  breadcrumb: { home: string; current: string; navLabel: string };
  hero: HeroContent & {
    actions: readonly { href: string; label: string; variant?: "primary" | "secondary" | "outline" }[];
  };
  whyPlatform: SectionHeadingContent & {
    paragraphs: readonly string[];
    items: readonly TitledDescription[];
  };
  architecture: SectionHeadingContent & {
    steps: readonly PlatformFlowStep[];
  };
  layers: SectionHeadingContent & {
    items: readonly TitledDescription[];
  };
  modules: SectionHeadingContent & {
    communication: string;
    entities: readonly EcosystemEntityContent[];
    rosterEyebrow: string;
    rosterTitle: string;
    rosterDescription: string;
    centralBadge: string;
  };
  map: SectionHeadingContent & {
    separationLabel: string;
  };
  disclaimer: string;
  disclaimerEyebrow: string;
  decisionFlow: SectionHeadingContent & {
    paragraphs: readonly string[];
    items: readonly TitledDescription[];
    doctrineLink: { href: string; label: string };
  };
  cta: CtaContent;
};

/**
 * Platform page (PageKey `ecosystem`, URLs /ecosystem · /ecosysteme).
 * Explains how CLEVONES functions — model before technology.
 * Entity roster: existing repository truth only. Clevone Mining is withheld
 * from public lists pending legal validation.
 */
export const ecosystemPageContent = {
  en: {
    meta: {
      title: "Ecosystem — CLEVONE activity lines and coordination model",
      description:
        "CLEVONE SARL's activity lines and how its coordination missions work: territory, actors, flows, data, decision, execution and measurement — with execution kept separate from coordination.",
    },
    breadcrumb: {
      home: "Home",
      current: "Ecosystem",
      navLabel: "Breadcrumb",
    },
    hero: {
      eyebrow: "Ecosystem",
      title: "One company, several activity lines, one coordination model.",
      subtitle:
        "In a coordination mission, CLEVONE connects actors, information and decisions — and holds no stake in the execution of that initiative.",
      tagline: "Model first. Coordination before improvisation.",
      actions: [
        {
          href: "#architecture",
          label: "See how coordination works",
        },
      ],
    },
    whyPlatform: {
      eyebrow: "Why a platform",
      title: "Isolated tools don't create governed coordination.",
      description:
        "When each function runs in a silo, no one shares rules, visibility, or a neutral place to structure decisions.",
      paragraphs: [
        "A logistics system, a spreadsheet, or a bilateral agreement can each be useful. Alone, they don't create institutional clarity.",
        "Without a coordination layer, actors duplicate effort, data stays fragmented, and serious counterparties can't evaluate what's proposed.",
      ],
      items: [
        {
          title: "Fragmented visibility",
          description: "Each tool holds a partial view. No shared picture of how actors, flows, and decisions connect.",
        },
        {
          title: "Informal decision paths",
          description: "When coordination happens outside documented frameworks, accountability depends on individuals.",
        },
        {
          title: "Execution without structure",
          description: "Launching operations before roles and compliance are defined amplifies risk instead of creating value.",
        },
      ],
    },
    architecture: {
      eyebrow: "Architecture",
      title: "From territory to measurable coordination",
      description: "One sequence. Technology serves it — it doesn't replace it.",
      steps: [
        {
          title: "Territory",
          description: "Read the institutional and economic context — before design or capital.",
        },
        {
          title: "Actors",
          description: "Identify legitimate institutions, enterprises, logistics actors, and strategic counterparts by role.",
        },
        {
          title: "Flows",
          description: "Map economic circulation, dependencies, and gaps as architecture — not operational plans.",
        },
        {
          title: "Platform",
          description: "In a coordination mission, CLEVONE provides the neutral hub where rules, documentation and coordination align actors.",
        },
        {
          title: "Execution",
          description: "Delivery stays with the actors who carry the initiative. Any CLEVONE operational role is declared and kept separate.",
        },
        {
          title: "Evidence",
          description: "Reporting and documentation close the loop — making decisions auditable over time.",
        },
      ],
    },
    layers: {
      eyebrow: "Layers",
      title: "Five layers of the coordination model",
      description: "Each layer has one job. Together they form the platform.",
      items: [
        {
          title: "Territorial layer",
          description: "Context, constraints, and institutional setting — the foundation for every design choice.",
        },
        {
          title: "Coordination layer",
          description: "Neutral interfaces that align actors around documented objectives, roles, and protocols.",
        },
        {
          title: "Knowledge layer",
          description: "Structured information and educational capacity that support informed institutional decisions.",
        },
        {
          title: "Governance layer",
          description: "Roles, reporting lines, compliance checkpoints, and escalation paths.",
        },
        {
          title: "Execution layer",
          description: "Operational activity delivered by specialized or separated entities — never confused with governance.",
        },
      ],
    },
    modules: {
      eyebrow: "Modules",
      title: "Specialized entities connect through the hub",
      description: "Each entity has a defined mandate. Coordination passes through CLEVONE SARL.",
      communication:
        "Modules extend domain capacity — technology, business software, media and economic analysis, secure digital coordination, scientific knowledge, and education and training — around CLEVONE SARL.",
      rosterEyebrow: "Entity roster",
      rosterTitle: "Each entity, a defined mandate",
      rosterDescription: "Specialized platforms serve distinct functions — coordinated through governance, never substituting it.",
      centralBadge: "Company hub",
      entities: [
        {
          name: "CLEVONE SARL",
          domain: "clevones.com",
          href: "https://clevones.com",
          role: "Congolese technology and business company",
          description:
            "The legal entity: software and digital services, trade and distribution, logistics, industry, energy, media, education, advisory and events.",
          operational: false,
          central: true,
        },
        {
          name: "CLEVONE Technologies",
          domain: "clevones.com",
          href: "/solutions",
          role: "Technology and digital transformation",
          description:
            "The technology line of the CLEVONE SARL ecosystem — software, digital platforms, and IT services. No separate legal registration is claimed on this site.",
          operational: false,
          internal: true,
        },
        {
          name: "CLEVONE DMS",
          domain: "clevones.com/solutions/clevone-dms",
          href: "/solutions/clevone-dms",
          role: "Digital Management System",
          description:
            "Commercial software for modern businesses: sales, customers, inventory, invoices, dashboards, reports, and governed access. Capabilities follow the product roadmap.",
          operational: false,
          internal: true,
        },
        {
          name: "CLEVODIA",
          domain: "clevones.media",
          href: "https://clevones.media",
          role: "Media and economic intelligence",
          description:
            "Economic analysis and strategic reporting on institutions, territories, and flows — extending the media and creative industries domain.",
          operational: false,
        },
        {
          name: "CLEVONET",
          domain: "extranet.clevones.com",
          href: "https://extranet.clevones.com",
          role: "Extranet and secure infrastructure",
          description:
            "Secure access, collaboration workflows, reporting, document management, and sovereign digital coordination — the digital infrastructure layer.",
          operational: false,
        },
        {
          name: "BICUNI",
          domain: "bicuni.online",
          href: "https://bicuni.online",
          role: "Scientific digital library",
          description:
            "Digital archive for theses, dissertations, academic publications, and scientific knowledge — supporting education and capacity-building.",
          operational: false,
        },
        {
          name: "Btlearn",
          domain: "btlearn.org",
          href: "https://btlearn.org",
          role: "Education and training",
          description:
            "Education and training in languages, IT, business, leadership, cloud, and professional skills — strengthening human and institutional capacity.",
          operational: false,
        },
        {
          name: "Clevone Mining",
          domain: "mining.clevones.com",
          href: "https://mining.clevones.com",
          role: "Ecosystem project / entity with distinct status",
          description:
            "Clevone Mining is presented as an ecosystem project / entity with distinct status. No separate legal registration is claimed on this site except for CLEVONE SARL.",
          operational: false,
          hidden: true,
        },
      ],
    },
    map: {
      eyebrow: "Hub topology",
      title: "CLEVONE SARL at the center, specialization at the perimeter",
      description: "Technology, software, media, knowledge, and education connect through the company hub.",
      separationLabel: "Operational separation",
    },
    disclaimerEyebrow: "Clarification",
    disclaimer: "Ecosystem lines are activities or projects of CLEVONE SARL. No separate legal registration is claimed on this site except for CLEVONE SARL.",
    decisionFlow: {
      eyebrow: "Governance of decisions",
      title: "How decisions circulate",
      description: "Decisions follow documented roles, reporting, and review — not informal discretion.",
      paragraphs: [
        "Reading and flow mapping inform governance design. Governance defines who decides, who reports, and how compliance is verified.",
        "Collaboration protocols align legitimate actors. Strategic reporting sustains accountability over time.",
      ],
      items: [
        {
          title: "Roles before action",
          description: "Responsibilities and escalation paths are defined before coordination opens.",
        },
        {
          title: "Documentation discipline",
          description: "Decisions and protocols are recorded in governed formats — not informal channels.",
        },
        {
          title: "Separation of execution",
          description: "In a coordination mission, delivery stays with the actors who carry it. Any CLEVONE operational role is declared in advance and kept separate.",
        },
      ],
      doctrineLink: {
        href: "/governance",
        label: "Read the governance doctrine",
      },
    },
    cta: {
      title: "Review documented evidence",
      description: "Credibility rests on verifiable architecture, methodology, and documentation.",
      actions: [{ href: "/evidence", label: "Review documented evidence" }],
    },
  },
  fr: {
    meta: {
      title: "Écosystème — lignes d'activité et modèle de coordination de CLEVONE",
      description:
        "Les lignes d'activité de CLEVONE SARL et le fonctionnement de ses missions de coordination : territoire, acteurs, flux, données, décision, exécution et mesure — l'exécution restant séparée de la coordination.",
    },
    breadcrumb: {
      home: "Accueil",
      current: "Écosystème",
      navLabel: "Fil d'Ariane",
    },
    hero: {
      eyebrow: "Écosystème",
      title: "Une société, plusieurs lignes d'activité, un modèle de coordination.",
      subtitle:
        "Dans une mission de coordination, CLEVONE relie acteurs, informations et décisions — et n'est pas partie prenante de l'exécution de cette initiative.",
      tagline: "Le modèle d'abord. La coordination avant l'improvisation.",
      actions: [
        {
          href: "#architecture",
          label: "Voir comment fonctionne la coordination",
        },
      ],
    },
    whyPlatform: {
      eyebrow: "Pourquoi une plateforme",
      title: "Des outils isolés ne créent pas une coordination gouvernée.",
      description:
        "Lorsque chaque fonction opère en silo, personne ne partage les règles, la visibilité ou un lieu neutre pour structurer les décisions.",
      paragraphs: [
        "Un système logistique, un tableur ou un accord bilatéral peuvent chacun être utiles. Seuls, ils ne créent pas de clarté institutionnelle.",
        "Sans couche de coordination, les acteurs dupliquent les efforts, les données restent fragmentées et les contreparties sérieuses ne peuvent pas évaluer ce qui est proposé.",
      ],
      items: [
        {
          title: "Visibilité fragmentée",
          description: "Chaque outil détient une vue partielle. Aucune image partagée de la façon dont acteurs, flux et décisions se relient.",
        },
        {
          title: "Chemins de décision informels",
          description: "Lorsque la coordination se fait hors cadres documentés, la redevabilité dépend des personnes.",
        },
        {
          title: "Exécution sans structure",
          description: "Lancer des opérations avant que rôles et conformité soient définis amplifie le risque au lieu de créer de la valeur.",
        },
      ],
    },
    architecture: {
      eyebrow: "Architecture",
      title: "Du territoire à une coordination mesurable",
      description: "Une séquence unique. La technologie la sert — elle ne la remplace pas.",
      steps: [
        {
          title: "Territoire",
          description: "Lire le contexte institutionnel et économique — avant conception ou capital.",
        },
        {
          title: "Acteurs",
          description: "Identifier institutions, entreprises, acteurs logistiques et contreparties stratégiques légitimes par rôle.",
        },
        {
          title: "Flux",
          description: "Cartographier circulation économique, dépendances et lacunes comme architecture — non comme plans opérationnels.",
        },
        {
          title: "Plateforme",
          description: "Dans une mission de coordination, CLEVONE fournit le hub neutre où règles, documentation et coordination alignent les acteurs.",
        },
        {
          title: "Exécution",
          description: "La livraison reste aux acteurs qui portent l'initiative. Tout rôle opérationnel de CLEVONE est déclaré et séparé.",
        },
        {
          title: "Preuves",
          description: "Reporting et documentation ferment la boucle — rendant les décisions auditables dans le temps.",
        },
      ],
    },
    layers: {
      eyebrow: "Couches",
      title: "Cinq couches du modèle de coordination",
      description: "Chaque couche a une fonction. Ensemble, elles forment la plateforme.",
      items: [
        {
          title: "Couche territoriale",
          description: "Contexte, contraintes et cadre institutionnel — fondation de tout choix de conception.",
        },
        {
          title: "Couche de coordination",
          description: "Interfaces neutres qui alignent les acteurs autour d'objectifs, de rôles et de protocoles documentés.",
        },
        {
          title: "Couche de connaissance",
          description: "Informations structurées et capacités éducatives au service de décisions institutionnelles éclairées.",
        },
        {
          title: "Couche de gouvernance",
          description: "Rôles, lignes de reporting, points de conformité et voies d'escalade.",
        },
        {
          title: "Couche d'exécution",
          description: "Activité opérationnelle délivrée par des entités spécialisées ou séparées — jamais confondue avec la gouvernance.",
        },
      ],
    },
    modules: {
      eyebrow: "Modules",
      title: "Les entités spécialisées se connectent via le hub",
      description: "Chaque entité a un mandat défini. La coordination passe par CLEVONE SARL.",
      communication:
        "Les lignes d'activité étendent les capacités — technologies, progiciel, médias, infrastructure numérique, savoir scientifique et formation — autour de CLEVONE SARL.",
      rosterEyebrow: "Registre des entités",
      rosterTitle: "Chaque ligne, un mandat défini",
      rosterDescription: "Des surfaces spécialisées servent des fonctions distinctes — sans affirmation juridique séparée, hormis CLEVONE SARL.",
      centralBadge: "Hub sociétaire",
      entities: [
        {
          name: "CLEVONE SARL",
          domain: "clevones.com",
          href: "https://clevones.com",
          role: "Société congolaise de technologies et d'affaires",
          description:
            "La personne morale : logiciels et services numériques, commerce et distribution, logistique, industrie, énergie, médias, éducation, conseil et événementiel.",
          operational: false,
          central: true,
        },
        {
          name: "CLEVONE Technologies",
          domain: "clevones.com",
          href: "/domaines",
          role: "Technologies et transformation numérique",
          description:
            "La ligne technologique de l'écosystème CLEVONE SARL — logiciels, plateformes numériques et services informatiques. Aucune immatriculation juridique distincte n'est affirmée sur ce site.",
          operational: false,
          internal: true,
        },
        {
          name: "CLEVONE DMS",
          domain: "clevones.com/domaines/clevone-dms",
          href: "/domaines/clevone-dms",
          role: "Progiciel de gestion numérique",
          description:
            "Progiciel commercial pour les entreprises modernes : ventes, clients, stocks, factures, tableaux de bord, rapports et accès gouvernés. Les capacités suivent la feuille de route produit.",
          operational: false,
          internal: true,
        },
        {
          name: "CLEVODIA",
          domain: "clevones.media",
          href: "https://clevones.media",
          role: "Médias et intelligence économique",
          description:
            "Analyse économique et reporting stratégique sur institutions, territoires et flux — prolongeant le domaine des médias et des industries créatives.",
          operational: false,
        },
        {
          name: "CLEVONET",
          domain: "extranet.clevones.com",
          href: "https://extranet.clevones.com",
          role: "Extranet et infrastructure sécurisée",
          description:
            "Accès sécurisé, flux de travail collaboratifs, reporting, gestion documentaire et coordination numérique souveraine — la couche d'infrastructure numérique.",
          operational: false,
        },
        {
          name: "BICUNI",
          domain: "bicuni.online",
          href: "https://bicuni.online",
          role: "Bibliothèque numérique scientifique",
          description:
            "Archive numérique de thèses, mémoires, publications académiques et savoirs scientifiques — au service de l'éducation et du renforcement des capacités.",
          operational: false,
        },
        {
          name: "Btlearn",
          domain: "btlearn.org",
          href: "https://btlearn.org",
          role: "Formation",
          description:
            "Formation en langues, informatique, gestion, leadership, cloud et compétences professionnelles — renforçant les capacités humaines et institutionnelles.",
          operational: false,
        },
        {
          name: "Clevone Mining",
          domain: "mining.clevones.com",
          href: "https://mining.clevones.com",
          role: "Projet / entité de l'écosystème à statut distinct",
          description:
            "Clevone Mining est présentée comme un projet / une entité de l'écosystème à statut distinct. Aucune immatriculation juridique distincte n'est affirmée sur ce site, hormis celle de CLEVONE SARL.",
          operational: false,
          hidden: true,
        },
      ],
    },
    map: {
      eyebrow: "Topologie du hub",
      title: "CLEVONE SARL au centre, la spécialisation en périphérie",
      description: "Technologies, progiciels, médias, savoir et éducation se relient au hub sociétaire.",
      separationLabel: "Séparation opérationnelle",
    },
    disclaimerEyebrow: "Précision",
    disclaimer: "Les lignes de l'écosystème sont des activités ou projets de CLEVONE SARL. Aucune immatriculation juridique distincte n'est affirmée sur ce site, hormis celle de CLEVONE SARL.",
    decisionFlow: {
      eyebrow: "Gouvernance des décisions",
      title: "Comment circulent les décisions",
      description: "Les décisions suivent des rôles, un reporting et un examen documentés — non une discrétion informelle.",
      paragraphs: [
        "La lecture et la cartographie des flux informent la conception de la gouvernance. Celle-ci définit qui décide, qui rend compte et comment la conformité est vérifiée.",
        "Les protocoles de collaboration alignent les acteurs légitimes. Le reporting stratégique soutient la redevabilité dans le temps.",
      ],
      items: [
        {
          title: "Les rôles avant l'action",
          description: "Responsabilités et voies d'escalade sont définies avant l'ouverture de la coordination.",
        },
        {
          title: "Discipline documentaire",
          description: "Décisions et protocoles sont consignés dans des formats gouvernés — non dans des canaux informels.",
        },
        {
          title: "Séparation de l'exécution",
          description: "Dans une mission de coordination, la livraison reste aux acteurs qui la portent. Tout rôle opérationnel de CLEVONE est déclaré à l'avance et séparé.",
        },
      ],
      doctrineLink: {
        href: "/gouvernance",
        label: "Lire la doctrine de gouvernance",
      },
    },
    cta: {
      title: "Consulter les preuves documentées",
      description: "La crédibilité repose sur une architecture, une méthodologie et une documentation vérifiables.",
      actions: [{ href: "/preuves", label: "Consulter les preuves documentées" }],
    },
  },
} as const satisfies LocalizedPageContent<EcosystemPageContent>;
