# TASK_REPORT

[X100-CURSOR]

[X200-CURSOR]

## ID

T094

## Statut

EN_COURS

## Objectif

Guide et scripts versionnés pour installer un serveur de production neuf, sécurisé dès le départ, et remettre clevones.com en ligne (ancien projet GCP supprimé).

## Résultat

Implémenté et testé localement. Aucune action sur une infrastructure réelle. MERGED=NO, DEPLOYED=NO.

## Fichiers créés

- `docs/deploy/NOUVEAU-SERVEUR.md`, `docs/deploy/FICHE-SERVEUR.md`
- `ops/bootstrap/{10-system,20-database,30-app,35-first-admin,40-service,50-nginx,60-verify,70-backups,clevones-backup}.sh`, `ops/bootstrap/lib/commun.sh`
- `ops/systemd/clevones-web.service`, `ops/systemd/clevones-backup.{service,timer}`, `ops/nginx/*.conf`, `ops/gcs/sauvegardes-cycle-de-vie.json`
- `scripts/ci-shellcheck.mjs`, `scripts/ops-bootstrap.test.mjs`, `reports/tasks/T094.md`

## Fichiers modifiés

- `DEPLOYMENT.md`, `docs/security/PRODUCTION-HARDENING.md`, `PROJECT_CONTEXT.md`, `docs/BACKUPS.md`, `docs/SECRETS.md`, `.github/workflows/ci.yml`, `scripts/ci-gate.mjs`, `backlog.json`

## Commandes

- npm ci, x200:validate, x200:test, npm test, lint, tsc, x200:scan-secrets, git diff --check, ci-shellcheck (shellcheck 0.11.0)
- conteneur ubuntu:24.04 : 10-system.sh --dry-run ; 20-database.sh réel ×3 (PostgreSQL 16 du conteneur)

## Tests réussis

- x200:test 89/89 ; npm test 279/279 ; ops-bootstrap 12/12 ; shellcheck 10 fichiers OK
- 20-database.sh : création, relance (mot de passe conservé), rotation ; .env 600 clevones ; accès réseau refusé ; 0 occurrence de « password » dans le journal PostgreSQL

## Tests échoués

- aucun

## Lint

- PASS

## Type-check

- PASS

## Build

- non exécuté localement (aucun code applicatif modifié) ; CI FULL

## Sécurité

- SECRET_VALUES_EXPOSED=NO
- ENV_MODIFIED=NO
- PRISMA_MIGRATION=0
- MERGED=NO
- DEPLOYED=NO

## Commit

- branche `ops/new-production-server`

## Pull Request

- à ouvrir

## Preuves

- reports/tasks/T094.md

## Risques

- 30-app.sh, 40-service.sh, 50-nginx.sh et 70-backups.sh n'ont été exécutés qu'en dry-run : premier usage réel par le propriétaire sur la VM

## Blocage

- aucun

## Prochaine tâche prête

- aucune automatique
