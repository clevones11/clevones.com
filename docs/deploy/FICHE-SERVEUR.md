# Fiche du serveur de production — clevones.com

À remplir par le propriétaire pendant et après l'installation ([`NOUVEAU-SERVEUR.md`](NOUVEAU-SERVEUR.md)).

**Aucun secret ici** : ni mot de passe, ni contenu de `.env`, ni clé privée, ni phrase de passe, ni code de secours MFA. Ces éléments vont dans le gestionnaire de mots de passe ou sur support hors ligne. Les valeurs ci-dessous (IP, ID de projet) ne sont pas secrètes, mais évitez de les publier hors du dépôt si Cloudflare est adopté plus tard (l'IP doit alors rester discrète).

## Hébergement

| Élément | Valeur |
|---|---|
| Compte Google (propriétaire du projet) | À RENSEIGNER |
| Double authentification du compte | À RENSEIGNER (oui / méthode) |
| ID du projet Google Cloud | À RENSEIGNER |
| Compte de facturation, moyen de paiement de secours | À RENSEIGNER |
| Budget mensuel et seuils | À RENSEIGNER (montant) — 50 % / 90 % / 100 % |
| Adresse qui reçoit budget, suspension, sécurité | À RENSEIGNER |
| Région / zone | À RENSEIGNER |
| Mesures gcping (europe-west1 / africa-south1, médianes, dates) | À RENSEIGNER |
| Type de VM | À RENSEIGNER (recommandé : e2-medium) |
| Nom de la VM | `clevones-prod` |
| Disque | 30 Go pd-balanced |
| Adresse IP statique (`clevones-ip`) | À RENSEIGNER |
| Accès SSH | À RENSEIGNER (IAP recommandé / clé + IP) |
| Compte de service de la VM | `clevones-vm@<PROJET>.iam.gserviceaccount.com` |
| Protection contre la suppression | À RENSEIGNER (activée ?) |

## Installation

| Élément | Valeur |
|---|---|
| Date d'installation | À RENSEIGNER |
| SHA déployé (40 caractères) | À RENSEIGNER |
| Ubuntu (`cat /etc/os-release`) | À RENSEIGNER |
| Node.js / npm | À RENSEIGNER |
| PostgreSQL (`SHOW server_version`) | À RENSEIGNER |
| Nginx / Certbot | À RENSEIGNER |
| Dossier de l'application | `/home/clevones/apps/clevones.com` |
| Base / rôle | `clevones_prod` / `clevones_app` |
| Service | `clevones-web` (systemd) |
| Certificat : date d'émission, expiration | À RENSEIGNER |

## DNS (Squarespace)

| Élément | Valeur |
|---|---|
| Capture des enregistrements avant modification (où elle est rangée) | À RENSEIGNER |
| A `@` (ancienne → nouvelle) | `35.187.57.95` → À RENSEIGNER |
| `www` (type, ancienne → nouvelle) | À RENSEIGNER |
| AAAA supprimés | À RENSEIGNER (aucun / lesquels) |
| MX et TXT e-mail inchangés (vérifié le) | À RENSEIGNER |

## Sauvegardes

| Élément | Valeur |
|---|---|
| Bucket Cloud Storage | À RENSEIGNER |
| Emplacement du bucket | À RENSEIGNER (recommandé : EU) |
| Empreinte de la clé GPG de sauvegarde | À RENSEIGNER |
| Où sont rangées les deux copies de la clé PRIVÉE (sans la clé elle-même) | À RENSEIGNER |
| Sauvegardes locales sur la VM | `/var/backups/clevones.com` (14 dernières) |
| Premier test de restauration VM (date, `RESTORE_TEST_OK`) | À RENSEIGNER |
| Premier déchiffrement hors Google Cloud (date, `sha256sum -c` OK) | À RENSEIGNER |
| Où est rangée la copie hebdomadaire hors Google Cloud | À RENSEIGNER |

## Surveillance

| Élément | Valeur |
|---|---|
| Test de disponibilité `/health` (créé le) | À RENSEIGNER |
| Alerte certificat < 14 jours | À RENSEIGNER |
| Agent Ops + alerte disque 90 % | À RENSEIGNER (oui / contrôle manuel) |
| Canal e-mail des alertes (test reçu le) | À RENSEIGNER |

## Recette (étape 9)

| Contrôle | Date | Résultat |
|---|---|---|
| `/health` | | |
| Pages FR et EN | | |
| Devis → `/admin/contacts` | | |
| Connexion admin + enrôlement MFA | | |
| Codes de secours rangés hors de l'ordinateur | | |
| Téléphone, navigation privée | | |
| `bash ops/bootstrap/60-verify.sh` → `CONTROLES_PUBLICS_OK` | | |

## Journal

| Date | SHA | Opération | Par |
|---|---|---|---|
| À RENSEIGNER | | installation initiale | |
