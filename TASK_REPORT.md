# TASK_REPORT

[X100-CURSOR]

[X200-CURSOR]

## ID

T099

## Statut

TERMINÉE

## Objectif

Corriger trois défauts des scripts `ops/bootstrap`, constatés par le propriétaire à l'installation du serveur AWS (Ubuntu 24.04.5, SHA `afa5fe3`) et contournés à la main :

1. `10-system.sh`, étape 7/9 : `sshd -t` échoue (« Missing privilege separation directory: /run/sshd ») tant que ssh, activé par socket, n'a reçu aucune connexion ; le message d'échec conseille à tort de supprimer le durcissement.
2. `10-system.sh --cloud=aws` : invitation à tester une nouvelle connexion SSH, alors que l'accès se fait par Session Manager.
3. `30-app.sh` : journal du démarrage d'essai créé dans `/tmp`, donné à `clevones` puis ouvert par root ; `fs.protected_regular` refuse (« Permission denied »), l'essai ne démarre pas et `/health` échoue.

## Résultat

Implémenté, testé, CI FULL validée sur `main`, fusionné par le propriétaire (PR #31, commit `ac2e5ac`). MERGED=YES, DEPLOYED=NO : à vérifier sur le serveur AWS en relançant les scripts avec ce SHA.

Nouvelle fonction `appliquer_config_ssh` dans `ops/bootstrap/lib/commun.sh`, appelée par l'étape 7 :

- crée `/run/sshd` (0755) avant `sshd -t`, donc aussi avant `sshd -T` ;
- recharge `ssh.service` seulement s'il tourne ; s'il est inactif et que `ssh.socket` est actif, rien n'échoue : sshd lira la configuration à la prochaine connexion ; si aucun des deux n'est actif, simple avertissement ;
- en cas de refus, affiche le message de `sshd -t` et indique les causes possibles (fichier de durcissement, autre fichier de configuration, système) au lieu de conseiller de supprimer le durcissement.

Défaut 2 : le message « Vérifiez MAINTENANT… NOUVELLE connexion SSH » n'apparaît plus qu'avec `--acces ssh`.

Défaut 3 : le journal d'essai est créé dans un dossier privé de root (`mktemp -d`, 0700), sans `chown`. Root ouvre le fichier et le processus d'essai hérite du descripteur. Le dossier est supprimé à la sortie.

`docs/security/PRODUCTION-HARDENING.md` : même correction pour la procédure manuelle (`reload` remplacé par `try-reload-or-restart`, création de `/run/sshd`).

## Fichiers créés

- `reports/tasks/T099.md`

## Fichiers modifiés

- `ops/bootstrap/lib/commun.sh`, `ops/bootstrap/10-system.sh`, `ops/bootstrap/30-app.sh`
- `scripts/ops-bootstrap.test.mjs`
- `docs/security/PRODUCTION-HARDENING.md`
- `backlog.json`, `BACKLOG.md`, `reports/tasks/T097.md` (archive du rapport T097)

## Commandes

- x200:quality-gate T099, x200:test, x200:scan-secrets, git diff --check

## Tests réussis

- x200:quality-gate T099 : 4/4
- x200:test : 112 réussis, 1 ignoré, 0 échec
- `scripts/ops-bootstrap.test.mjs` : 25/25, dont 7 nouveaux. Défaut 1 : 5 tests avec faux `sshd` et `systemctl` (socket seul, service actif, aucun des deux, configuration refusée, ordre dans `10-system.sh`). Défauts 2 et 3 : un test chacun
- les nouveaux tests sur l'ancien code : 7 échecs
- défaut 3 reproduit dans un conteneur `ubuntu:24.04` (`fs.protected_regular=1`, root et un utilisateur `clevones`) : ancien code « Permission denied », nouveau code écrit par `clevones` dans un dossier `700 root`
- shellcheck 0.12.0 (image `koalaman/shellcheck:stable`), options de la CI, 10 scripts : aucun avertissement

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
- DEPLOYED=NO : le serveur AWS reprendra l'étape 2 avec le SHA fusionné, à l'initiative du propriétaire

## Commit

- `cca550c` (défaut 1) et `7b02721` (défauts 2 et 3) ; fusion `ac2e5ac36cbd767ad7918002521f9003b21037f3` sur `main`

## Pull Request

- https://github.com/clevones11/clevones.com/pull/31, fusionnée le 2026-12-18

## Preuves

- reports/tasks/T099.md
- CI `main` https://github.com/clevones11/clevones.com/actions/runs/50376499108 (`quality` FULL, 2e tentative : la 1re a échoué au checkout, github.com injoignable depuis le runner)
- CodeQL https://github.com/clevones11/clevones.com/actions/runs/50376498911

## Risques

- défaut 1 testé avec de faux `sshd` et `systemctl`, pas avec le vrai sshd d'Ubuntu 24.04 : à confirmer en relançant `10-system.sh --cloud=aws` puis `30-app.sh` sur le serveur

## Blocage

- aucun

## Prochaine tâche prête

- aucune automatique
