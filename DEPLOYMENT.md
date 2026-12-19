# Déploiement et rollback — Clevones.com

> **Ancien hébergement SUPPRIMÉ (12/2026).** Le projet Google Cloud `clevonegroup`, la VM `clevones-serveur` (`europe-west1-b`, IP `35.187.57.95`), le processus PM2 `clevones-com` et toutes les sauvegardes listées ci-dessous (T004, T005, T026) n'existent plus. Aucune donnée n'en est récupérable. Ce document est conservé comme **historique**.
>
> **Nouveau serveur** : deux variantes versionnées, mêmes scripts `ops/bootstrap/*` :
>
> - **Google Cloud** : [`docs/deploy/NOUVEAU-SERVEUR.md`](docs/deploy/NOUVEAU-SERVEUR.md) (T094, comportement par défaut des scripts) ;
> - **AWS** : [`docs/deploy/NOUVEAU-SERVEUR-AWS.md`](docs/deploy/NOUVEAU-SERVEUR-AWS.md) (T095, scripts avec `--cloud=aws`).
>
> Valeurs à noter dans [`docs/deploy/FICHE-SERVEUR.md`](docs/deploy/FICHE-SERVEUR.md).
>
> | Élément | Nouveau serveur |
> |---|---|
> | Variante en service (GCP ou AWS) | À RENSEIGNER |
> | Projet GCP ou compte AWS / région | À RENSEIGNER (fiche serveur) |
> | VM ou instance / IP statique ou Elastic IP | À RENSEIGNER (fiche serveur) |
> | Application | `/home/clevones/apps/clevones.com`, utilisateur `clevones` sans sudo |
> | Processus | service systemd `clevones-web` (plus de PM2) |
> | Base | `clevones_prod`, rôle `clevones_app`, PostgreSQL 18 (PGDG) |
> | Sauvegardes | `/var/backups/clevones.com` + bucket Cloud Storage ou S3, chiffré (étape 10 du guide) |
> | Mise à jour | `sudo bash ops/bootstrap/30-app.sh --sha <SHA>` depuis la copie d'installation |

Runbook local pour l’exploitation. Aucun secret, mot de passe, jeton ou contenu de `.env` n’est documenté ici. Aucune migration, aucun redémarrage et aucun déploiement ne sont autorisés par T004.

## Espace équipe : `workspace.clevones.com` (T097, non déployé)

À exécuter par le propriétaire, dans cet ordre. Rien n'est automatisé.

**Serveur AWS actuel** : suivez plutôt le guide pas à pas [`docs/deploy/OUVERTURE-WORKSPACE.md`](docs/deploy/OUVERTURE-WORKSPACE.md). Il précise où lancer chaque commande, ajoute `workspace.clevones.com` au certificat existant et donne les contrôles. Le résumé ci-dessous reste valable pour un autre serveur.

1. **Sauvegarder la base** (étape 10 du guide), puis déployer le commit par la procédure habituelle (`30-app.sh`). La migration `20261212120000_add_workspace_reports` est additive.
2. **DNS** : `workspace` en `CNAME` vers `clevones.com` (forme en place) ou en `A` vers l'adresse IP du serveur, jamais les deux. Attendre que le nom réponde.
3. **Nginx**, depuis la copie d'installation :

   ```bash
   sudo install -m 644 ops/nginx/workspace.clevones.com.conf /etc/nginx/sites-available/workspace.clevones.com.conf
   ```

   ```bash
   sudo ln -s /etc/nginx/sites-available/workspace.clevones.com.conf /etc/nginx/sites-enabled/
   ```

   ```bash
   sudo nginx -t && sudo systemctl reload nginx
   ```

4. **Certificat** (obligatoire : HSTS `includeSubDomains` est déjà actif sur `clevones.com`) :

   ```bash
   sudo certbot --nginx -d workspace.clevones.com --redirect
   ```

5. **Variable** : dans le `.env` du serveur, `WORKSPACE_HOST` reçoit le nom d'hôte seul, sans `https://` ni chemin. Puis :

   ```bash
   sudo systemctl restart clevones-web
   ```

   Une valeur mal formée, ou égale à l'hôte de `APP_ORIGIN`, empêche le démarrage.

6. **Vérifier** : `https://workspace.clevones.com/contact` répond 404 ; `https://clevones.com/workspace` redirige vers l'hôte du Workspace ; la connexion demande la MFA.
7. **Comptes** : un `SUPER_ADMIN` crée les premiers comptes dans `/admin/users`. Guide : [`docs/workspace/RAPPORTS.md`](docs/workspace/RAPPORTS.md).

**Fermer l'espace** : vider `WORKSPACE_HOST` et redémarrer. `/workspace` répond alors 404 partout et l'entrée du pied de page disparaît. Les données restent en base.

## Périmètre T004 (historique, serveur supprimé)

| Élément | Valeur |
|---|---|
| Projet GCP | `clevonegroup` |
| VM | `clevones-serveur` (`europe-west1-b`) |
| Application servie | `/home/clevones/apps/clevones.com` |
| HEAD production constaté | `10dbe97` |
| Base source | `clevones_prod` |
| PostgreSQL | 15.19 |
| Processus applicatif | PM2 `clevones-com` (online, PID inchangé pendant T004) |

Version PostgreSQL de l'ancien serveur : 15.19 (relevé T004). Le nouveau serveur utilise PostgreSQL 18 (dépôt PGDG), comme la CI depuis la PR #17 : `pg_dump` et serveur sont de même version majeure.

T004 n’a pas modifié le code servi, n’a pas touché à `.env`, n’a pas exécuté `prisma migrate deploy`, n’a pas redémarré PM2, Nginx ou PostgreSQL, et n’a supprimé aucune ancienne sauvegarde.

## Sauvegarde vérifiée

Racine : `/home/clevones/backups/clevones.com`

Dossier UTC : `20260907T020712Z`

| Fichier | Permissions |
|---|---|
| dossier | `700` |
| `clevones_prod.dump` | `600` |
| `SHA256SUMS` | `600` |

- Format `pg_dump` custom, compression 9, `--no-owner --no-privileges`
- Écriture via fichier `.partial` puis `mv` atomique
- Compte système `postgres` (aucun mot de passe lu dans `.env`)
- `pg_restore --list` : TOC lisible (dump version 1.14, 20 entrées d’archive)
- SHA-256 : `01e056d12e7a5e8b21805de973acdd9c58d589ef7403753bfea528c371e099e1`
- Taille dump : 7464 octets
- Test de restauration : base temporaire `clevones_t004_restore_20260907t020712z` uniquement, puis `dropdb` de cette base seulement
- `clevones_prod` toujours présente après le test

## Scripts

À exécuter **sur la VM**, jamais depuis la CI GitHub.

```bash
bash scripts/backup-postgres.sh
bash scripts/verify-backup.sh \
  --dump /home/clevones/backups/clevones.com/<STAMP>/clevones_prod.dump
```

Test de restauration temporaire (interdit sur `clevones_prod`) :

```bash
bash scripts/verify-backup.sh \
  --dump /home/clevones/backups/clevones.com/<STAMP>/clevones_prod.dump \
  --restore-test \
  --temp-db clevones_t004_restore_<stamp>
```

Le dump est lu par le propriétaire du fichier et envoyé à `pg_restore` sur l’entrée standard, afin de conserver le mode `600`.

## T005 — état après déploiement contrôlé

Le 2026-09-07, T005 a appliqué `20260904191500_add_admin_mfa` puis a servi le commit `1c33a65` via PM2 `clevones-com`. Dump pré-T005 : `20260907T134843Z` (mode `600`, checksum vérifié, restauration temporaire hors `clevones_prod`). Le dump T004 `20260907T020712Z` est conservé. Aucun enrôlement SUPER_ADMIN.

## Rollback après migration MFA

La restauration **sur `clevones_prod`** n’est **pas** une commande de ce dépôt. Elle exigerait :

- une décision humaine explicite ;
- une nouvelle sauvegarde post-incident ;
- un runbook hors bande.

Ne pas coller de `DROP DATABASE clevones_prod`, de `pg_restore` vers `clevones_prod`, ni de `UPDATE` SQL dans un ticket.

## Prérequis sans déploiement

```bash
npm run x200:deploy-check -- --json
```

Cette commande vérifie la branche, la présence de ce runbook et l’absence de migrate/PM2. Elle **ne déploie pas**. Une documentation de sauvegarde ne prouve pas que la sauvegarde existe encore ni qu’une restauration récente a été rejouée.

## T011 — planification préparée, non activée

L’automatisation quotidienne (systemd service + timer) est documentée dans `docs/BACKUPS.md` et versionnée sous `ops/systemd/`. T011 **n’active pas** le timer, n’installe pas les unités sur la VM, ne supprime pas les dumps T004/T005, et ne restaure pas `clevones_prod`.

Wrapper : `scripts/run-scheduled-backup.sh` (appelle les scripts T004). Rétention : `scripts/retain-postgres-backups.sh --dry-run`.

## T026 — déploiement contrôlé 2026-09-10

Après `[X200-OWNER-AUTH]`, production sert le SHA figé `1c2f4f884ac1a5633a2104258dbe1babc1dda274` (detached). Dump pré-déploiement `20260910T110552Z` (mode `700`/`600`, checksum `04943daf…87d2`, `pg_restore --list` OK, restore-test `clevones_t026_restore_20260910t110552z` puis drop de cette base seulement). Cinq migrations additives appliquées une fois. `npm ci` + `next build` OK. PM2 `clevones-com` restart unique (`--update-env`), online, unstable=0. Nginx `-t` OK, non redémarré. `clevones_prod` non restaurée. PR #1 reste Draft. Aucun merge `main`.

## Interdit

- `prisma migrate reset`, `prisma db push` destructif, `DROP DATABASE`
- redémarrage PostgreSQL ou Nginx pour « valider » une sauvegarde
- affichage de `.env` ou de l’environnement PM2
- suppression d’anciennes sauvegardes
- push vers `main`, merge ou déploiement automatique
