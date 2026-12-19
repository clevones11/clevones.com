import assert from "node:assert/strict";
import test from "node:test";

import { whatsAppDiagnosticUrl } from "@/lib/constants/company";
import { ecosystemLinks } from "@/lib/constants/ecosystem";
import {
  entiteSiteExterne,
  lienExternePermis,
  lienSiteExterne,
  siteExterneConnu,
  sitesExternes,
} from "@/lib/constants/external-sites";
import { getContent } from "@/lib/i18n";

type Lien = { chemin: string; url: string };

/** Toutes les adresses absolues du contenu publié, hors entités masquées (hidden). */
function adressesAbsolues(valeur: unknown, chemin: string, trouvees: Lien[] = []): Lien[] {
  if (typeof valeur === "string") {
    if (/^https?:\/\//i.test(valeur)) trouvees.push({ chemin, url: valeur });
  } else if (Array.isArray(valeur)) {
    valeur.forEach((element, i) => adressesAbsolues(element, `${chemin}[${i}]`, trouvees));
  } else if (valeur && typeof valeur === "object") {
    if ((valeur as { hidden?: unknown }).hidden === true) return trouvees;
    for (const [cle, element] of Object.entries(valeur)) {
      adressesAbsolues(element, `${chemin}.${cle}`, trouvees);
    }
  }
  return trouvees;
}

function motif(url: string): string {
  return siteExterneConnu(url) ? "site marqué hors ligne" : "domaine absent de lib/constants/external-sites.ts";
}

test("sites externes : trois sites de l'écosystème sont hors ligne, sans lien", () => {
  for (const cle of ["clevodia", "clevonet", "bicuni"] as const) {
    assert.equal(sitesExternes[cle].enLigne, false, cle);
    assert.equal(lienSiteExterne(cle), undefined, cle);
    assert.deepEqual(entiteSiteExterne(cle), { comingSoon: true }, cle);
  }
  assert.deepEqual(
    [sitesExternes.clevodia.nom, sitesExternes.bicuni.nom, sitesExternes.clevonet.nom, sitesExternes.btlearn.nom],
    ["CLEVODIA", "BICUNI", "CLEVONET", "Btlearn"],
  );
});

test("sites externes : Btlearn renvoie à btlearn.org", () => {
  assert.equal(lienSiteExterne("btlearn"), "https://btlearn.org");
  assert.deepEqual(entiteSiteExterne("btlearn"), { href: "https://btlearn.org", domain: "btlearn.org", comingSoon: false });
  assert.equal(lienExternePermis("https://btlearn.org"), true);
});

test("sites externes : seuls le site et les domaines en ligne de la liste sont permis", () => {
  assert.equal(lienExternePermis("https://clevones.media"), false, "hors ligne");
  assert.equal(lienExternePermis("https://extranet.clevones.com/x"), false, "sous-domaine hors ligne");
  assert.equal(lienExternePermis("https://bicuni.online"), false);
  assert.equal(lienExternePermis("https://inconnu.example"), false, "absent de la liste");
  assert.equal(lienExternePermis("https://workspace.clevones.com"), false, "sous-domaine non listé");
  assert.equal(lienExternePermis("https://clevones.com/contact"), true, "le site lui-même");
  assert.equal(lienExternePermis("/ecosysteme"), true, "adresse relative");
  assert.equal(lienExternePermis("https://wa.me/243828320130"), true);
});

test("sites externes : le contenu publié (FR et EN) ne renvoie qu'à des sites permis", () => {
  for (const locale of ["fr", "en"] as const) {
    const liens = adressesAbsolues(getContent(locale), locale);
    assert.ok(liens.length > 0, `${locale} : adresses trouvées`);
    const interdits = liens
      .filter(({ url }) => !lienExternePermis(url))
      .map(({ chemin, url }) => `${chemin} → ${url} (${motif(url)})`);
    assert.deepEqual(interdits, [], interdits.join("\n"));
  }
  for (const link of ecosystemLinks) {
    assert.ok(lienExternePermis(link.href), `ecosystemLinks : ${link.href}`);
  }
  assert.ok(lienExternePermis(whatsAppDiagnosticUrl("fr")));
});

test("sites externes : l'écosystème affiche « bientôt » sans domaine pour les sites hors ligne, Btlearn lié", () => {
  for (const locale of ["fr", "en"] as const) {
    const content = getContent(locale);
    const entites = [...content.pages.ecosystem.modules.entities, ...content.pages.home.ecosystem.entities];
    for (const nom of ["CLEVODIA", "CLEVONET", "BICUNI"]) {
      const trouvees = entites.filter((entite) => entite.name === nom);
      assert.equal(trouvees.length, 2, `${locale} ${nom} : page Écosystème et accueil`);
      for (const entite of trouvees) {
        assert.equal(entite.href, undefined, `${locale} ${nom} : pas de lien`);
        assert.equal("domain" in entite ? entite.domain : undefined, undefined, `${locale} ${nom} : pas de domaine`);
        assert.equal(entite.comingSoon, true, `${locale} ${nom} : mention`);
      }
    }
    const btlearn = entites.filter((entite) => entite.name === "Btlearn");
    assert.equal(btlearn.length, 2, `${locale} Btlearn : page Écosystème et accueil`);
    for (const entite of btlearn) {
      assert.equal(entite.href, "https://btlearn.org", `${locale} Btlearn : lien`);
      assert.equal(entite.comingSoon, false, `${locale} Btlearn : sans mention`);
    }
    assert.equal(content.shell.comingSoonBadge, locale === "fr" ? "bientôt" : "coming soon");
  }
});
