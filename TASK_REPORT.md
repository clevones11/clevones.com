# TASK_REPORT

[X100-CURSOR]

[X200-CURSOR]

## ID

T100

## Statut

TERMINÉE

## Objectif

Défaut 4 constaté par le propriétaire à l'installation du serveur AWS : l'étape 4/4 de `ops/bootstrap/50-nginx.sh` a échoué avant la bascule DNS (`clevones.com` résolvait encore vers l'ancienne IP GCP), alors que le Nginx local répondait 200 à `curl --resolve clevones.com:80:127.0.0.1 http://clevones.com/health`. Demande complémentaire : vérifier qu'une relance de `50-nginx.sh` après Certbot n'écrase pas les blocs HTTPS.

## Résultat

Implémenté, testé, CI FULL validée sur `main`, fusionné par le propriétaire (PR #33, commit `ed44f15`). MERGED=YES, DEPLOYED=NO : à vérifier sur le serveur AWS (`50-nginx.sh --dry-run`, puis relance et `diff`).

- **Contrôles 4/4** (`controles_nginx_locaux`, `ops/bootstrap/lib/commun.sh`) : toutes les requêtes nommées passent par `curl --resolve <nom>:80:127.0.0.1` (ou `:443`), donc par le Nginx local et jamais par le DNS public. `/health` est réessayé jusqu'à 10 s.
- **Relance après Certbot** : le code existant laissait déjà intact un fichier contenant « managed by Certbot ». Mais les contrôles attendaient alors 200 en HTTP et auraient échoué (Certbot répond 301 vers HTTPS), avec un message trompeur. Maintenant :
  - HTTPS reconnu par la marque de Certbot, `ssl_certificate` ou `listen … 443` (`site_nginx_en_https`) ;
  - fichier conservé octet pour octet, sauf `--forcer` (sauvegarde `*.bak-<date>`) ;
  - refus si `sites-enabled/clevones.com.conf` est un fichier ordinaire au lieu d'un lien ;
  - contrôles en HTTPS (certificat vérifié par curl), redirection HTTP → HTTPS, www → domaine nu ; sortie `NGINX_HTTPS_OK`.
- Constat : à `afa5fe3`, le contrôle `/health` visait déjà `http://127.0.0.1/health` avec l'en-tête `Host: clevones.com`, sans résolution DNS. Je n'ai pas pu reproduire le passage par le DNS. `--resolve` produit la même requête en HTTP et reste indispensable en HTTPS (SNI et vérification du certificat).

## Fichiers créés

- aucun

## Fichiers modifiés

- `ops/bootstrap/50-nginx.sh`, `ops/bootstrap/lib/commun.sh`
- `scripts/ops-bootstrap.test.mjs`
- `docs/deploy/NOUVEAU-SERVEUR.md`
- `backlog.json`, `BACKLOG.md`, `reports/tasks/T099.md` (archive du rapport T099), `reports/tasks/T100.md`

## Commandes

- x200:quality-gate T100, x200:test, x200:scan-secrets, git diff --check, shellcheck

## Tests réussis

- x200:quality-gate T100 : 4/4 ; x200:test : 120 réussis, 1 ignoré
- `scripts/ops-bootstrap.test.mjs` : 33/33, dont 8 nouveaux :
  - relance après Certbot : fichier au format Certbot inchangé, sans sauvegarde ;
  - HTTPS reconnu sans la marque ; version du dépôt reconnue comme HTTP ;
  - site HTTP mis à jour ; `--forcer` remplace avec sauvegarde ;
  - refus d'un fichier ordinaire dans `sites-enabled` ;
  - faux curl qui envoie vers « l'ancien serveur » (404) toute requête sans `--resolve` : contrôles HTTP avant Certbot, HTTPS après Certbot, échec des contrôles HTTP sur un site HTTPS ;
  - appels de `50-nginx.sh`
- shellcheck 0.12.0, options de la CI : aucun avertissement

## Tests échoués

- aucun

## Lint

- non concerné (aucun fichier TypeScript)

## Type-check

- non concerné

## Build

- non concerné

## Sécurité

- SECRET_VALUES_EXPOSED=NO
- ENV_MODIFIED=NO
- PRISMA_MIGRATION=0
- aucune dépendance ajoutée
- MERGED=YES
- DEPLOYED=NO

## Commit

- `b3b18f8` ; fusion `ed44f15251d53a01d654c6ec6a94de1fd02cbb23` sur `main`

## Pull Request

- https://github.com/clevones11/clevones.com/pull/33, fusionnée le 2026-12-18

## Preuves

- reports/tasks/T100.md
- CI `main` https://github.com/clevones11/clevones.com/actions/runs/50384254710 (`quality` FULL)
- CodeQL https://github.com/clevones11/clevones.com/actions/runs/50384254769

## Risques

- testé avec un fichier au format Certbot et un faux curl, pas avec le vrai Nginx : à confirmer sur le serveur par `sudo bash ops/bootstrap/50-nginx.sh --dry-run`, puis sans `--dry-run`

## Blocage

- aucun

## Prochaine tâche prête

- aucune automatique
