# TASK_REPORT

[X100-CURSOR]

[X200-CURSOR]

## ID

T104

## Statut

EN_CONTRÔLE

## Objectif

Documenter pas à pas l'ouverture de l'espace équipe (T097) sur le serveur AWS, en indiquant où lancer chaque commande, et signaler ce qui manque. Documentation seulement : aucune commande lancée sur le serveur.

## Résultat

Rédigé et relu contre le code. MERGED=NO, DEPLOYED=NO.

- `docs/deploy/OUVERTURE-WORKSPACE.md` : vérifications, DNS Squarespace, Nginx, certificat, `WORKSPACE_HOST`, premier `STAFF_MANAGER`, MFA, contrôles finaux, retour arrière, manques. Chaque commande indique où la lancer : FEDORA, CLOUDSHELL, SERVEUR ou NAVIGATEUR.
- Relevés faits dans le code :
  - aucun changement Workspace entre `afa5fe3` et `main` (`lib/workspace`, `app/workspace`, middleware, Prisma, `ops/nginx`, console `/admin/users`) : aucun déploiement nécessaire pour l'espace ;
  - `50-nginx.sh` n'installe pas `ops/nginx/workspace.clevones.com.conf` ; ce fichier s'ajoute à côté, sans toucher la configuration HTTPS de `clevones.com` ;
  - seule variable : `WORKSPACE_HOST`. Le guide l'écrit avec `env_ecrire` des scripts, sans afficher `.env`. Essayée sur un fichier fictif : la ligne est remplacée, le fichier reste en 600 ;
  - le premier `STAFF_MANAGER` se crée dans `/admin/users`, par un `SUPER_ADMIN`, avec step-up et journal : aucun script n'est nécessaire.
- `DEPLOYMENT.md` : renvoi vers le guide.
- DNS : le guide accepte un `CNAME` vers `clevones.com` (forme déjà en place, relevée par `dig` le 2026-12-19 : `clevones.com.` puis `13.38.232.233`, sans CAA ni AAAA) ou un `A`, avec la même vérification.

## Fichiers créés

- `docs/deploy/OUVERTURE-WORKSPACE.md`
- `reports/tasks/T104.md`

## Fichiers modifiés

- `DEPLOYMENT.md`
- `backlog.json`, `BACKLOG.md`, `reports/tasks/T103.md` (archive du rapport T103)

## Commandes

- x200:quality-gate T104 (validate, x200:test, scan-secrets, diff-check)

## Tests réussis

- x200:quality-gate T104 : 4/4

## Tests échoués

- aucun

## Lint

- non applicable (documentation)

## Type-check

- non applicable (documentation)

## Build

- non applicable (documentation)

## Sécurité

- SECRET_VALUES_EXPOSED=NO
- ENV_MODIFIED=NO
- PRISMA_MIGRATION=0
- aucune commande lancée sur le serveur
- MERGED=NO
- DEPLOYED=NO

## Commit

- à venir

## Pull Request

- à venir

## Preuves

- reports/tasks/T104.md

## Risques

- Les commandes du guide n'ont pas été exécutées sur le serveur. Les sorties attendues viennent du code et de la configuration du dépôt, pas d'un essai réel.
- Le guide suppose le certificat nommé `clevones.com` avec deux domaines : il fait vérifier ce point avec `certbot certificates` avant tout changement.

## Blocage

- aucun

## Prochaine tâche prête

- aucune automatique
