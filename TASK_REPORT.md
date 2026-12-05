# TASK_REPORT

[X100-CURSOR]

[X200-CURSOR]

## ID

T095

## Statut

EN_COURS

## Objectif

Variante AWS du guide d'installation du serveur de production (EC2, Session Manager, S3), la variante Google Cloud restant utilisable et inchangée par défaut.

## Résultat

Implémenté et testé localement. Aucune action sur une infrastructure réelle (AWS, serveur, DNS). MERGED=NO, DEPLOYED=NO. T094 clôturée dans le même cycle (PR #23 fusionnée, quality FULL main 17f4f9e).

## Fichiers créés

- `docs/deploy/NOUVEAU-SERVEUR-AWS.md`
- `ops/aws/{role-confiance-ec2,politique-ecriture-sauvegardes,politique-bucket-sauvegardes,sauvegardes-cycle-de-vie,cloudwatch-agent-disque}.json`
- `reports/tasks/T095.md`

## Fichiers modifiés

- `ops/bootstrap/lib/commun.sh`, `10-system.sh`, `70-backups.sh`, `clevones-backup.sh`, `30-app.sh` (course SC2337), `ops/systemd/clevones-backup.service` (description)
- `docs/deploy/NOUVEAU-SERVEUR.md`, `docs/deploy/FICHE-SERVEUR.md`, `DEPLOYMENT.md`, `PROJECT_CONTEXT.md`, `docs/BACKUPS.md`
- `scripts/ops-bootstrap.test.mjs`, `backlog.json`, `BACKLOG.md`

## Commandes

- x200:validate, x200:test, npm test, lint, tsc, x200:scan-secrets, git diff --check, ci-shellcheck (shellcheck 0.12.0 et 0.9.0)
- conteneur ubuntu:24.04 : dry-run 10-system (gcp et aws), 70-backups (gcp et aws), clevones-backup (aws, ancien backup.conf) ; signature SigV4 de curl 8.5 vérifiée

## Tests réussis

- x200:test 95/95 ; npm test 279/279 ; ops-bootstrap 18/18 ; shellcheck 10 fichiers OK
- sorties dry-run GCP identiques à `main` (hors une ligne d'information et les libellés)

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

- branche `ops/aws-variant`

## Pull Request

- à ouvrir

## Preuves

- reports/tasks/T095.md

## Risques

- chemin S3 exécuté seulement en dry-run et contre un vérificateur SigV4 local : premier envoi réel par le propriétaire sur l'instance (étape 10.3 du guide AWS)

## Blocage

- aucun

## Prochaine tâche prête

- aucune automatique
