# TASK_REPORT

[X100-CURSOR]

[X200-CURSOR]

## ID

T101

## Statut

TERMINÉE

## Objectif

Supprimer les liens cassés vers `clevones.media`, `bicuni.online` et `extranet.clevones.com` (aucun site hébergé ; `extranet.clevones.com` sans enregistrement DNS), centraliser les sites externes dans une seule configuration avec `enLigne`, et empêcher par un test tout lien vers un domaine non listé ou hors ligne.

## Résultat

Implémenté, testé, CI FULL validée sur `main`, fusionné par le propriétaire (PR #36, commit `5550bfe`). MERGED=YES, DEPLOYED=NO : en ligne au prochain déploiement.

- `lib/constants/external-sites.ts` : seule liste des sites externes, chacun avec `enLigne`.
  - CLEVODIA, CLEVONET, BICUNI, Btlearn : `false` (Btlearn sans adresse arrêtée).
  - Également listés, en ligne, parce que le site public y renvoie déjà : WhatsApp (`wa.me`) et les trois sources de la page Cybersécurité (INTERPOL, ACP, OSIRIS). Sans eux, le test demandé échouerait ; leurs liens ne changent pas.
- Contenus Écosystème et Accueil (FR et EN) : lien et domaine fournis par `entiteSiteExterne`, seulement si le site est en ligne ; sinon `comingSoon`.
- Pied de page, page Écosystème (cartes et carte de l'écosystème), section Écosystème de l'accueil : nom en texte simple, sans lien ni domaine, avec « bientôt » / « coming soon ».
- `ecosystemLinks` (`lib/constants/ecosystem.ts`, exporté mais non affiché) ne liste plus que les sites en ligne.
- Section Écosystème de l'accueil : elle aussi faisait ces trois liens, corrigée pour que le test passe.

## Fichiers créés

- `lib/constants/external-sites.ts`
- `lib/security/external-sites.test.ts`, `tests/e2e/external-links.spec.ts`
- `reports/tasks/T101.md`

## Fichiers modifiés

- `lib/i18n/content/pages/ecosystem.ts`, `lib/i18n/content/pages/home.ts`, `lib/i18n/content/types.ts`, `lib/i18n/content/fr.ts`, `lib/i18n/content/en.ts`
- `components/layout/footer.tsx`, `components/sections/ecosystem-page.tsx`, `components/sections/ecosystem-map.tsx`, `components/sections/ecosystem-preview.tsx`
- `lib/constants/ecosystem.ts`
- `backlog.json`, `BACKLOG.md`, `reports/tasks/T100.md` (archive du rapport T100)

## Commandes

- x200:quality-gate T101, npm test, lint, tsc, playwright (external-links, public-claims), x200:scan-secrets, git diff --check

## Tests réussis

- x200:quality-gate T101 : 7/7
- `lib/security/external-sites.test.ts` : 4/4. Il parcourt tout le contenu publié FR et EN (hors entités masquées) ; sur l'ancien contenu, il signale les 6 liens vers les sites hors ligne (FR, puis EN)
- `npm test` : 320/320
- Playwright, sur build de production, bureau et mobile : 6/6. `external-links.spec.ts` lit chaque page publique (sitemap et routes statiques) et refuse tout `<a href>` externe hors liste ou hors ligne ; `public-claims.spec.ts` (pas de lien vers btlearn.org) reste vert
- lint, tsc : PASS

## Tests échoués

- aucun

## Lint

- PASS

## Type-check

- PASS

## Build

- PASS (build de production lancé par Playwright)

## Sécurité

- SECRET_VALUES_EXPOSED=NO
- ENV_MODIFIED=NO
- PRISMA_MIGRATION=0
- aucune dépendance ajoutée
- MERGED=YES
- DEPLOYED=NO

## Commit

- `f4d5f59` ; fusion `5550bfe7d365b471de6d2b45d9c92f1f46e97830` sur `main`

## Pull Request

- https://github.com/clevones11/clevones.com/pull/36, fusionnée le 2026-12-19

## Preuves

- reports/tasks/T101.md
- CI `main` https://github.com/clevones11/clevones.com/actions/runs/50483285259 (`quality` FULL)
- CodeQL https://github.com/clevones11/clevones.com/actions/runs/50483285273

## Risques

- le test Playwright n'a pas été rejoué sur l'ancien code (un build de plus) ; le test unitaire, lui, échoue bien sur l'ancien contenu

## Blocage

- aucun

## Prochaine tâche prête

- aucune automatique
