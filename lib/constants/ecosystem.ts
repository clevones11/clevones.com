import { lienSiteExterne, sitesExternes, type CleSiteExterne } from "@/lib/constants/external-sites";
import type { EcosystemLink } from "@/types/ecosystem";

/**
 * Public ecosystem surfaces. No separate legal registration is claimed
 * here except for CLEVONE SARL (see lib/constants/company.ts).
 * External sites come from lib/constants/external-sites.ts and are listed only
 * while online (enLigne: true).
 * Clevone Mining is withheld from public lists pending legal validation.
 */
export const ecosystemLinks: readonly EcosystemLink[] = [
  { name: "CLEVONE Technologies", href: "/solutions", internal: true },
  { name: "CLEVONE DMS", href: "/solutions/clevone-dms", internal: true },
  ...(["clevodia", "clevonet", "bicuni", "btlearn"] as const satisfies readonly CleSiteExterne[]).flatMap(
    (cle) => {
      const href = lienSiteExterne(cle);
      return href ? [{ name: sitesExternes[cle].nom, href }] : [];
    },
  ),
];
