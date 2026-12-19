/**
 * Seule liste des sites externes vers lesquels le site public peut renvoyer.
 *
 * Un lien n'est rendu que si `enLigne` vaut true. Tant qu'un site n'est pas en
 * ligne, son nom s'affiche en texte simple avec la mention « bientôt » /
 * « coming soon », sans lien ni nom de domaine.
 *
 * Les tests `lib/security/external-sites.test.ts` et
 * `tests/e2e/external-links.spec.ts` échouent si une page renvoie vers un
 * domaine absent de cette liste, ou vers un site marqué hors ligne.
 * Le domaine du site lui-même (clevones.com, www.clevones.com) n'est pas externe.
 */
export type SiteExterne = {
  nom: string;
  /** Adresse publique ; null tant que le domaine n'est pas arrêté. */
  url: string | null;
  enLigne: boolean;
};

export const sitesExternes = {
  // Écosystème : ces trois domaines n'hébergent pas encore de site.
  clevodia: { nom: "CLEVODIA", url: "https://clevones.media", enLigne: false },
  clevonet: { nom: "CLEVONET", url: "https://extranet.clevones.com", enLigne: false },
  bicuni: { nom: "BICUNI", url: "https://bicuni.online", enLigne: false },

  // Btlearn : lien demandé par le propriétaire le 2026-12-19.
  btlearn: { nom: "Btlearn", url: "https://btlearn.org", enLigne: true },

  // Contact et sources citées (page Cybersécurité), en ligne.
  whatsapp: { nom: "WhatsApp", url: "https://wa.me", enLigne: true },
  interpol: { nom: "INTERPOL", url: "https://www.interpol.int", enLigne: true },
  acp: { nom: "Agence congolaise de presse", url: "https://acp.cd", enLigne: true },
  osiris: { nom: "OSIRIS", url: "https://www.osiris.sn", enLigne: true },
} as const satisfies Record<string, SiteExterne>;

export type CleSiteExterne = keyof typeof sitesExternes;

/** Domaines du site lui-même : jamais traités comme externes. */
export const domainesDuSite = ["clevones.com", "www.clevones.com"] as const;

function hote(url: string): string | null {
  try {
    return new URL(url).hostname.toLowerCase();
  } catch {
    return null;
  }
}

/** Adresse à utiliser comme lien, ou undefined si le site n'est pas en ligne. */
export function lienSiteExterne(cle: CleSiteExterne): string | undefined {
  const site: SiteExterne = sitesExternes[cle];
  return site.enLigne && site.url ? site.url : undefined;
}

/**
 * Champs d'affichage d'une entité de l'écosystème : lien et domaine seulement
 * si le site est en ligne, sinon la mention « bientôt » (`comingSoon`).
 */
export function entiteSiteExterne(cle: CleSiteExterne): {
  href?: string;
  domain?: string;
  comingSoon: boolean;
} {
  const href = lienSiteExterne(cle);
  if (!href) return { comingSoon: true };
  return { href, domain: hote(href) ?? undefined, comingSoon: false };
}

/**
 * Vrai si un lien vers cette adresse est permis : domaine du site, ou domaine
 * d'un site de la liste marqué en ligne. Les adresses relatives sont internes.
 */
export function lienExternePermis(url: string): boolean {
  if (!/^https?:\/\//i.test(url)) return true;
  const domaine = hote(url);
  if (!domaine) return false;
  if ((domainesDuSite as readonly string[]).includes(domaine)) return true;
  return Object.values(sitesExternes).some(
    (site: SiteExterne) => site.enLigne && site.url !== null && hote(site.url) === domaine,
  );
}

/** Domaine de l'adresse s'il figure dans la liste (en ligne ou non), sinon null. */
export function siteExterneConnu(url: string): SiteExterne | null {
  const domaine = hote(url);
  if (!domaine) return null;
  return (
    Object.values(sitesExternes).find(
      (site: SiteExterne) => site.url !== null && hote(site.url) === domaine,
    ) ?? null
  );
}
