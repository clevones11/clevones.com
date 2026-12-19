# TASK_REPORT

[X100-CURSOR]

[X200-CURSOR]

## ID

T105

## Statut

EN_CONTRÔLE

## Objectif

Tout compte créé par un administrateur choisit son propre mot de passe à la première connexion, avant tout autre accès à la console, à l'espace équipe ou au portail. C'est un préalable à l'ouverture du Workspace aux employés.

## Résultat

Implémenté et testé localement. MERGED=NO, DEPLOYED=NO. **Migration additive : exige un nouveau déploiement.**

- Migration `20261219140000_add_password_change_required` : `User.passwordChangeRequired BOOLEAN NOT NULL DEFAULT false`. Les comptes existants ne sont pas concernés.
- `createManagedUser` (console et API) pose l'indicateur pour tous les rôles.
- Tant que l'indicateur est vrai, la console, l'espace équipe et le portail refusent tout : les API répondent 401, et les pages redirigent vers `/admin/security/password`, `/workspace/password` ou `/portal/password`. La MFA reste exigée avant ce changement.
- Le changement vérifie le mot de passe actuel, la politique existante, la confirmation, et que le nouveau diffère de l'actuel. Il révoque les autres sessions (`sessionVersion`) et journalise `PASSWORD_CHANGED` ; un échec est journalisé en `PASSWORD_CHANGE_FAILED`. La session en cours est réémise, sans valoir step-up.
- Détails et limites : `reports/tasks/T105.md`. Guide : `docs/workspace/RAPPORTS.md`.

## Fichiers créés

- `prisma/migrations/20261219140000_add_password_change_required/migration.sql`
- `lib/auth/password-change.ts`, `lib/auth/password-change-labels.ts`, `components/auth/password-change-form.tsx`
- `app/admin/security/password/{page,actions}.ts(x)`, `app/workspace/password/{page,actions}.ts(x)`, `app/(dashboard)/portal/password/{page,actions}.ts(x)`
- `lib/auth/password-change.test.ts`, `lib/auth/integration/password-change-postgres.test.ts`, `tests/e2e/password-first-login.spec.ts`
- `reports/tasks/T105.md`

## Fichiers modifiés

- `prisma/schema.prisma`, `lib/auth/managed-users.ts`, `lib/auth/require-admin.ts`, `lib/auth/require-portal.ts`, `lib/auth/routes.ts`, `lib/admin/audit.ts`
- `lib/workspace/session.ts`, `lib/workspace/routes.ts`, `lib/workspace/content.ts`, `app/workspace/layout.tsx`
- `tests/e2e/workspace.spec.ts`, `tests/e2e/users-document-grant.spec.ts` (les comptes créés par la console changent désormais leur mot de passe)
- `docs/workspace/RAPPORTS.md`
- `backlog.json`, `BACKLOG.md`, `reports/tasks/T103.md` (clôture), `reports/tasks/T104.md` (archive du rapport T104)

## Commandes

- x200:quality-gate T105, intégration PostgreSQL (`test:mfa:postgres`), Playwright complet

## Tests réussis

- unitaires `lib/auth/password-change.test.ts` : 3/3
- intégration PostgreSQL, base locale éphémère : 14/14, dont 2 pour T105 (vérifications, révocation, audit, `createManagedUser` pour les 4 rôles, colonne additive)
- Playwright `password-first-login.spec.ts`, bureau et mobile : 2/2. Il couvre :
  - compte ADMIN créé dans la console : MFA, puis changement obligatoire ;
  - pages redirigées et API 401 tant que le changement n'est pas fait ;
  - refus du mot de passe actuel faux, d'un mot de passe faible, d'une confirmation différente, et d'un mot de passe identique ;
  - audit et ancien mot de passe refusé.
- Playwright `workspace.spec.ts` (espace équipe) et `users-document-grant.spec.ts` (portail), adaptés : verts
- Playwright complet, bureau et mobile, avec PostgreSQL local : 107 réussis, 1 ignoré (capture `offers.spec.ts`, bureau seulement, prévu)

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
- PRISMA_MIGRATION=1 (additive : une colonne, valeur par défaut false)
- aucune dépendance ajoutée
- jamais de mot de passe dans le journal d'audit
- MERGED=NO
- DEPLOYED=NO

## Commit

- à venir

## Pull Request

- à venir

## Preuves

- reports/tasks/T105.md

## Risques

- Les messages de la politique de mot de passe restent en français dans l'espace équipe en anglais.
- Tout compte créé avant le déploiement garde l'ancien comportement : aucun changement ne lui est demandé.

## Blocage

- aucun

## Prochaine tâche prête

- T106 (réinitialisation de la MFA et du mot de passe par le SUPER_ADMIN), à enregistrer
