import type { EcosystemLink } from "@/types/ecosystem";

/**
 * Public ecosystem surfaces. No separate legal registration is claimed
 * here except for CLEVONE SARL (see lib/constants/company.ts).
 * Btlearn has no live site yet, so it has no link here nor in the page contents.
 * Clevone Mining is withheld from public lists pending legal validation.
 */
export const ecosystemLinks: readonly EcosystemLink[] = [
  { name: "CLEVONE Technologies", href: "/solutions", internal: true },
  { name: "CLEVONE DMS", href: "/solutions/clevone-dms", internal: true },
  { name: "CLEVODIA", href: "https://clevones.media" },
  { name: "CLEVONET", href: "https://extranet.clevones.com" },
  { name: "BICUNI", href: "https://bicuni.online" },
] as const;
