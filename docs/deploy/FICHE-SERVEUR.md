# Fiche du serveur de production — clevones.com

À remplir par le propriétaire pendant et après l'installation ([`NOUVEAU-SERVEUR.md`](NOUVEAU-SERVEUR.md) pour Google Cloud, [`NOUVEAU-SERVEUR-AWS.md`](NOUVEAU-SERVEUR-AWS.md) pour AWS).

**Aucun secret ici** : ni mot de passe, ni contenu de `.env`, ni clé privée, ni phrase de passe, ni code de secours MFA. Ces éléments vont dans le gestionnaire de mots de passe ou sur support hors ligne. Les valeurs ci-dessous (IP, ID de projet) ne sont pas secrètes, mais évitez de les publier hors du dépôt si Cloudflare est adopté plus tard (l'IP doit alors rester discrète).

## Variante en service

| Élément | Valeur |
|---|---|
| Fournisseur en service (GCP ou AWS) | À RENSEIGNER |
| Depuis le (date de bascule DNS) | À RENSEIGNER |

## Hébergement — Google Cloud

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

## Hébergement — AWS

| Élément | Valeur |
|---|---|
| ID du compte AWS (12 chiffres) | À RENSEIGNER |
| Plan du compte | À RENSEIGNER (doit être *Paid plan*) |
| Adresse e-mail root (boîte surveillée) | À RENSEIGNER |
| MFA root (appareils, sans le code) / clés d'accès root | À RENSEIGNER — clés d'accès root : aucune |
| Administrateur | `clevones-admin` (MFA, sans clé d'accès) |
| URL de connexion (alias du compte) | À RENSEIGNER |
| Contacts facturation / opérations / sécurité | À RENSEIGNER |
| Crédits : montant, expiration (Billing → Credits, vérifié le) | À RENSEIGNER |
| Budget mensuel et seuils (crédits exclus) | À RENSEIGNER (montant) — 50 % / 90 % / 100 % + prévision 100 % |
| Coût mensuel estimé (calculateur) | À RENSEIGNER |
| Région | À RENSEIGNER |
| Mesures de latence (eu-west-3 / eu-west-1 / af-south-1, médianes, dates) | À RENSEIGNER |
| Type d'instance | À RENSEIGNER (recommandé : t3.medium) |
| ID de l'instance (`clevones-prod`) | À RENSEIGNER |
| AMI (ID, propriétaire `099720109477`) | À RENSEIGNER |
| Disque | 30 Gio gp3 chiffré, conservé à la suppression |
| Elastic IP (`clevones-ip`) | À RENSEIGNER |
| Security Group `clevones-web` (ID) | À RENSEIGNER — entrées 80/443 seulement |
| Accès | À RENSEIGNER (Session Manager recommandé / clé SSH + IP) |
| Rôle de l'instance | `clevones-prod-ec2` |
| IMDSv2 obligatoire / protection contre la suppression | À RENSEIGNER (oui / oui) |
| Bucket S3 de sauvegarde, région | À RENSEIGNER |
| Health check Route 53 / alarme disque (créés le, e-mails confirmés) | À RENSEIGNER |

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
| A `@` (ancienne → nouvelle IP statique ou Elastic IP) | `35.187.57.95` → À RENSEIGNER |
| `www` (type, ancienne → nouvelle) | À RENSEIGNER |
| AAAA supprimés | À RENSEIGNER (aucun / lesquels) |
| MX et TXT e-mail inchangés (vérifié le) | À RENSEIGNER |

## Sauvegardes

| Élément | Valeur |
|---|---|
| Bucket (Cloud Storage ou S3) | À RENSEIGNER |
| Emplacement du bucket | À RENSEIGNER (recommandé : EU) |
| Empreinte de la clé GPG de sauvegarde | À RENSEIGNER |
| Où sont rangées les deux copies de la clé PRIVÉE (sans la clé elle-même) | À RENSEIGNER |
| Sauvegardes locales sur la VM | `/var/backups/clevones.com` (14 dernières) |
| Premier test de restauration VM (date, `RESTORE_TEST_OK`) | À RENSEIGNER |
| Premier déchiffrement hors du fournisseur (date, `sha256sum -c` OK) | À RENSEIGNER |
| Où est rangée la copie hebdomadaire hors du fournisseur | À RENSEIGNER |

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
