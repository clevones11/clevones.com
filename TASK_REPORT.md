# TASK_REPORT

[X100-CURSOR]

[X200-CURSOR]

## ID

T096

## Statut

EN_CONTRÔLE

## Objectif

Positionnement public du 12/12/2026 : une promesse de sécurité, trois expertises (sites web, applications web sur mesure, cybersécurité).

## Résultat

Implémenté et testé localement. MERGED=NO, DEPLOYED=NO.

## Fichiers créés

- `app/(public)/{domaines/{sites-web,applications-sur-mesure,cybersecurite},solutions/{websites,custom-web-apps,cybersecurity}}/page.tsx`
- `components/sections/{expertise-page,expertise-cards,applied-security}.tsx`, `components/layout/nav-dropdown.tsx`, `components/seo/service-json-ld.tsx`, `components/ui/whatsapp-diagnostic-button.tsx`
- `lib/i18n/content/pages/expertises.ts`, `lib/contact/offers.test.ts`, `tests/e2e/offers.spec.ts`, `reports/tasks/T096.md`

## Fichiers modifiés

- accueil, Solutions, contact, en-tête, pied de page, routes et navigation FR/EN, plan du site, métadonnées de l'accueil, FAQ
- `lib/constants/{company,contact-form-options}.ts`, `lib/contact/admin.ts`, `lib/validation/initiative-submission.ts`, `lib/initiative-submission-email.ts`, `/admin/contacts` et son export
- `DECISIONS.md`, `backlog.json`, `BACKLOG.md`

## Commandes

- x200:quality-gate T096, x200:test, npm test, lint, tsc, build, test:mfa:postgres, playwright test, x200:scan-secrets, git diff --check

## Tests réussis

- x200:quality-gate T096 : 8/8 sur `5feec0a` (un premier passage avait échoué : coupure DNS vers Google Fonts pendant le build)
- npm test 289/289 ; x200:test 88 réussis, 1 ignoré (outils client PostgreSQL absents du poste) ; PostgreSQL 11/11 (base de test neuve)
- Playwright 89 réussis, 1 ignoré volontairement (captures faites une seule fois, projet desktop), build de production, base neuve
- captures 375 et 1280 px : `tests/e2e/evidence/expertises-*.png` (hors Git, jointes à l'artefact CI)

## Tests échoués

- aucun

## Lint

- PASS

## Type-check

- PASS

## Build

- PASS

## Sécurité

- SECRET_VALUES_EXPOSED=NO
- ENV_MODIFIED=NO
- PRISMA_MIGRATION=0
- CSP inchangée, aucun script tiers
- MERGED=NO
- DEPLOYED=NO

## Commit

- branche `feat/offres-decembre-2026`

## Pull Request

- `feat/offres-decembre-2026` vers `main`, prête à relire ; fusion = décision du propriétaire

## Preuves

- reports/tasks/T096.md

## Risques

- conflit de registre attendu avec la PR #24 (T095), qui modifie aussi `backlog.json`, `BACKLOG.md` et `TASK_REPORT.md`

## Blocage

- aucun

## Prochaine tâche prête

- aucune automatique
