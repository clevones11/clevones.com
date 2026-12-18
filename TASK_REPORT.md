# TASK_REPORT

[X100-CURSOR]

[X200-CURSOR]

## ID

T099

## Statut

EN_CONTRÔLE

## Objectif

Corriger l'étape 7/9 de `ops/bootstrap/10-system.sh` : sur Ubuntu 24.04, `sshd -t` échoue (« Missing privilege separation directory: /run/sshd ») tant que ssh, activé par socket, n'a reçu aucune connexion. Constaté par le propriétaire à l'installation du serveur AWS (Ubuntu 24.04.5, SHA `afa5fe3`), contourné à la main par `install -d -m 0755 /run/sshd`.

## Résultat

Implémenté et testé localement. Nouvelle fonction `appliquer_config_ssh` dans `ops/bootstrap/lib/commun.sh`, appelée par l'étape 7 :

- crée `/run/sshd` (0755) avant `sshd -t`, donc aussi avant `sshd -T` ;
- recharge `ssh.service` seulement s'il tourne ; s'il est inactif et que `ssh.socket` est actif, rien n'échoue : sshd lira la configuration à la prochaine connexion ; si aucun des deux n'est actif, simple avertissement ;
- en cas de refus, affiche le message de `sshd -t` et indique les causes possibles (fichier de durcissement, autre fichier de configuration, système) au lieu de conseiller de supprimer le durcissement.

`docs/security/PRODUCTION-HARDENING.md` : même correction pour la procédure manuelle (`reload` remplacé par `try-reload-or-restart`, création de `/run/sshd`).

## Fichiers créés

- `reports/tasks/T099.md`

## Fichiers modifiés

- `ops/bootstrap/lib/commun.sh`, `ops/bootstrap/10-system.sh`
- `scripts/ops-bootstrap.test.mjs`
- `docs/security/PRODUCTION-HARDENING.md`
- `backlog.json`, `BACKLOG.md`, `reports/tasks/T097.md` (archive du rapport T097)

## Commandes

- x200:quality-gate T099, x200:test, x200:scan-secrets, git diff --check

## Tests réussis

- x200:quality-gate T099 : 4/4
- x200:test : 110 réussis, 1 ignoré, 0 échec
- `scripts/ops-bootstrap.test.mjs` : 23/23, dont 5 nouveaux (faux `sshd` et `systemctl`) : socket seul, service actif, aucun des deux, configuration refusée, ordre dans `10-system.sh`
- les mêmes tests sur l'ancien code : 5 échecs, dont « Missing privilege separation directory »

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
- shellcheck : exécuté par la CI (absent du poste local)
- MERGED=NO
- DEPLOYED=NO : le serveur AWS reprendra l'étape 2 avec le SHA fusionné, à l'initiative du propriétaire

## Commit

- à venir

## Pull Request

- à venir

## Preuves

- reports/tasks/T099.md

## Risques

- testé avec de faux `sshd` et `systemctl`, pas sur un vrai Ubuntu 24.04 : à confirmer en relançant `10-system.sh --cloud=aws` sur le serveur

## Blocage

- aucun

## Prochaine tâche prête

- aucune automatique
