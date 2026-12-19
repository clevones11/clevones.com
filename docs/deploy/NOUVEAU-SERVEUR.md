# Installer le nouveau serveur de production de clevones.com

Tâche X200 : T094. Ce guide remplace l'ancien hébergement (projet Google Cloud `clevonegroup`, VM `clevones-serveur`, IP `35.187.57.95`), **supprimé en 12/2026** sans donnée récupérable.

Il est écrit pour quelqu'un qui n'est pas administrateur système. Suivez les étapes **dans l'ordre**. Chaque étape se termine par un **contrôle** : ne passez à la suivante que si le contrôle est bon.

Rien dans ce guide n'a été exécuté par l'auteur : c'est vous qui tapez chaque commande. Aucun secret n'est écrit dans ce dépôt ni affiché par les scripts.

Notez au fur et à mesure les valeurs non secrètes (projet, zone, IP, versions, dates) dans [`FICHE-SERVEUR.md`](FICHE-SERVEUR.md).

**Deux variantes.** Ce guide installe le serveur sur **Google Cloud** (scripts sans option, comportement par défaut). Pour **AWS**, suivez [`NOUVEAU-SERVEUR-AWS.md`](NOUVEAU-SERVEUR-AWS.md) (T095) : il reprend les étapes 2 à 9 d'ici et détaille compte, serveur EC2, sauvegardes S3 et surveillance (scripts lancés avec `--cloud=aws`). La variante en service est indiquée dans la fiche serveur.

## Où taper les commandes

| Repère | Où | Comment l'ouvrir |
|---|---|---|
| 🌐 **Console** | Console Google Cloud dans le navigateur | <https://console.cloud.google.com> |
| ☁️ **Cloud Shell** | Terminal Google dans le navigateur, déjà connecté à votre compte | icône `>_` en haut à droite de la console |
| 🖥️ **VM** | Terminal du serveur | Console → Compute Engine → Instances de VM → bouton **SSH** sur la ligne `clevones-prod` |
| 💻 **Ordinateur** | Terminal de votre ordinateur | Terminal (macOS, Linux) ou PowerShell / Kleopatra (Windows) |
| 🔤 **Squarespace** | Gestion DNS du domaine | <https://account.squarespace.com/domains> |

Copiez les commandes exactement. Dans les commandes, remplacez seulement les parties entre `<…>`.

## Vue d'ensemble

| Étape | Où | Script ou action | Contrôle attendu |
|---|---|---|---|
| 0 | 🌐 | compte, projet, budget, API | budget visible, API activées |
| 1 | ☁️ | VM, IP statique, pare-feu, SSH par IAP | `Ubuntu 24.04` affiché |
| 2 | 🖥️ | `sudo bash ops/bootstrap/10-system.sh` | `SOCLE_SYSTEME_OK` |
| 3 | 🖥️ | `sudo bash ops/bootstrap/20-database.sh` | `BASE_DE_DONNEES_OK` |
| 4 | 🖥️ | `sudo bash ops/bootstrap/30-app.sh --sha <SHA>` puis `sudo bash ops/bootstrap/35-first-admin.sh` | `APPLICATION_OK`, `PREMIER_ADMIN_OK` |
| 5 | 🖥️ | `sudo bash ops/bootstrap/40-service.sh` | `SERVICE_OK`, puis survie à un redémarrage |
| 6 | 🖥️ | `sudo bash ops/bootstrap/50-nginx.sh` | `NGINX_HTTP_OK` |
| 7 | 🔤 | enregistrements A de `@` et `www` | dns.google renvoie la nouvelle IP |
| 8 | 🖥️ | `certbot`, puis `bash ops/bootstrap/60-verify.sh` | `CONTROLES_PUBLICS_OK` |
| 9 | 🌐 📱 | recette : pages, devis, admin, MFA | tout coché |
| 10 | ☁️ 🖥️ 💻 | bucket, clé GPG, `sudo bash ops/bootstrap/70-backups.sh` | `SAUVEGARDES_OK` + déchiffrement réussi sur 💻 |
| 11 | 🌐 | uptime check, alertes | e-mail de test reçu |
| 12 | — | plus tard : e-mail, Cloudflare, eroish | non exécuté maintenant |

Le serveur n'est **en production** qu'après l'étape 10 (premier test de restauration réussi).

Tous les scripts acceptent `--dry-run` (affiche ce qui serait fait, sans rien modifier) et `--help`. Ils sont **relançables** : en cas d'arrêt, corrigez la cause indiquée en français, puis relancez la même commande.

---

## Étape 0 — Compte Google Cloud (🌐 navigateur)

**Pourquoi c'est vital.** L'ancien serveur a disparu avec son projet. Un projet supprimé, ou suspendu pour un problème de facturation (carte expirée, paiement refusé, budget non suivi), fait disparaître la VM et ses disques. Les réglages ci-dessous réduisent ce risque ; les sauvegardes hors de Google Cloud (étape 10) le couvrent.

1. **Double authentification du compte Google** : <https://myaccount.google.com/security> → *Validation en deux étapes* → activer. Préférez une clé de sécurité ou l'application Google Authenticator au SMS. Imprimez les codes de secours et rangez-les hors de l'ordinateur.
2. **Projet dédié** : Console → sélecteur de projet (en haut) → *Nouveau projet*. Nom `clevones-prod`. L'**ID du projet** doit être unique au monde : notez celui que Google affiche (par exemple `clevones-prod` ou `clevones-prod-123456`) dans la fiche. Dans la suite, `<PROJET>` désigne cet ID.
3. **Facturation** : Console → *Facturation* → associer un compte de facturation au projet. Vérifiez le moyen de paiement et sa date d'expiration ; ajoutez un moyen de paiement de secours si possible.
4. **Budget avec alertes** : *Facturation* → *Budgets et alertes* → *Créer un budget*.
   - Champ d'application : projet `<PROJET>`.
   - Montant : **à choisir par vous** (mensuel).
   - Seuils : 50 %, 90 %, 100 % (réel).
   - Destinataires : une adresse que vous lisez vraiment (*Gérer les notifications* → administrateurs de facturation, ou un canal e-mail Cloud Monitoring).
   - Un budget **prévient**, il n'arrête pas le serveur.
5. **Contacts essentiels** : Console → *IAM et administration* → *Contacts essentiels* → mettre la même adresse surveillée pour *Facturation*, *Suspension* et *Sécurité*. C'est par là que Google prévient avant une suspension.
6. **API nécessaires seulement** (☁️ Cloud Shell) :

   ```bash
   gcloud config set project <PROJET>
   gcloud services enable compute.googleapis.com storage.googleapis.com iap.googleapis.com
   ```

   Compute Engine (la VM), Cloud Storage (les sauvegardes), IAP (l'accès SSH sans port 22 public, étape 1). Cloud Monitoring sera activé à l'étape 11.

**Contrôle** : `gcloud services list --enabled` affiche `compute.googleapis.com`, `storage.googleapis.com` et `iap.googleapis.com` ; le budget apparaît dans *Budgets et alertes*. Sinon : vérifiez que la facturation est bien liée au projet (les API refusent de s'activer sans elle).

---

## Étape 1 — Créer la VM (☁️ Cloud Shell)

### Choix à faire

**Taille.** Recommandé : **`e2-medium`** (2 vCPU partagés, 4 Go). `npm run build` (Next.js) consomme beaucoup de mémoire et peut s'arrêter avec `Killed` en dessous de 4 Go, alors que PostgreSQL et Nginx tournent à côté.
Alternative moins chère : `e2-small` (2 Go) avec un fichier d'échange de 2 Go (`--swap 2G` à l'étape 2). Limites : construction plus lente (le disque sert de mémoire), risque d'arrêt sur un pic, et moins de marge quand le trafic augmente. Une VM se redimensionne plus tard (arrêt, changement de type, démarrage).

**Disque.** 30 Go, type *balanced* (`pd-balanced`).

**Région.** Les visiteurs sont surtout en RDC.

| | `europe-west1` (Belgique, ancien choix) | `africa-south1` (Johannesburg) |
|---|---|---|
| Distance | plus loin géographiquement | plus proche géographiquement |
| Chemin réseau réel depuis Kinshasa | inconnu : le trafic africain passe souvent par l'Europe | inconnu : dépend des opérateurs |
| Prix | à vérifier dans le [simulateur](https://cloud.google.com/products/calculator) | en général plus cher, à vérifier |
| Gammes disponibles | toutes | vérifier que `e2-medium` est proposé dans la zone |

Ne vous fiez à aucun chiffre de latence annoncé : **mesurez**. Depuis Kinshasa, sur les connexions habituelles des visiteurs (fibre de bureau et données mobiles), ouvrez <https://gcping.com> (outil public non officiel qui mesure le temps de réponse de chaque région Google Cloud depuis votre navigateur). Notez la médiane de `europe-west1` et `africa-south1`, à trois moments de la journée, dans la fiche. Choisissez la région la plus rapide ; à égalité, `europe-west1` est moins chère.

Dans la suite : `<REGION>` = `europe-west1` ou `africa-south1`, `<ZONE>` = une zone de cette région (`europe-west1-b`, `africa-south1-a`…).

**Accès SSH.** Recommandé : **IAP**. Le port 22 n'est ouvert qu'à la plage `35.235.240.0/20` de Google ; Google vérifie votre identité (compte avec double authentification) avant d'ouvrir le tunnel. Le bouton **SSH** de la console utilise ce chemin.
Alternative : clé SSH + port 22 ouvert seulement à votre IP. Limites : l'IP d'une box ou d'un téléphone change, et vous perdez l'accès jusqu'à la mise à jour de la règle ; l'IP partagée d'un opérateur mobile ouvre le port à d'autres abonnés ; il faut gérer et protéger la clé privée vous-même.

### Commandes (☁️ Cloud Shell)

```bash
gcloud config set project <PROJET>

# 1. Adresse IP externe STATIQUE : sans elle, l'IP change au redémarrage et le DNS ne pointe plus vers le serveur.
gcloud compute addresses create clevones-ip --region <REGION>
gcloud compute addresses describe clevones-ip --region <REGION> --format='value(address)'

# 2. Compte de service dédié à la VM (sans aucun rôle pour l'instant ; l'écriture des sauvegardes est ajoutée à l'étape 10).
gcloud iam service-accounts create clevones-vm --display-name "VM clevones.com"

# 3. La VM.
gcloud compute instances create clevones-prod \
  --zone <ZONE> \
  --machine-type e2-medium \
  --image-family ubuntu-2404-lts-amd64 --image-project ubuntu-os-cloud \
  --boot-disk-size 30GB --boot-disk-type pd-balanced \
  --address clevones-ip \
  --tags clevones-web \
  --service-account clevones-vm@<PROJET>.iam.gserviceaccount.com \
  --scopes cloud-platform \
  --metadata enable-oslogin=TRUE \
  --shielded-secure-boot --shielded-vtpm --shielded-integrity-monitoring \
  --deletion-protection
```

Notez l'adresse IP affichée par la 2ᵉ commande dans la fiche : c'est `<IP_STATIQUE>`. `--deletion-protection` empêche une suppression accidentelle de la VM (il faut d'abord retirer la protection).

Une adresse statique **non attachée** à une VM est facturée : ne la gardez pas si vous abandonnez la VM.

### Pare-feu Google Cloud : 80 et 443 publics, rien d'autre

```bash
# Règles créées par défaut avec le réseau « default » : SSH, RDP et ping ouverts à tout Internet.
gcloud compute firewall-rules list --format='table(name,sourceRanges.list(),allowed[].map().firewall_rule().list())'
gcloud compute firewall-rules delete default-allow-ssh default-allow-rdp default-allow-icmp --quiet

# Web public.
gcloud compute firewall-rules create clevones-allow-web --network default --direction INGRESS \
  --action allow --rules tcp:80,tcp:443 --source-ranges 0.0.0.0/0 --target-tags clevones-web

# SSH par IAP uniquement (recommandé).
gcloud compute firewall-rules create clevones-allow-ssh-iap --network default --direction INGRESS \
  --action allow --rules tcp:22 --source-ranges 35.235.240.0/20 --target-tags clevones-web
```

Alternative clé SSH (à la place de la dernière règle) : `--source-ranges <VOTRE_IP>/32`, votre IP étant celle affichée par <https://ifconfig.me>. À refaire à chaque changement d'IP.

La règle `default-allow-internal` (trafic entre VM du même réseau privé) peut rester : elle n'ouvre rien vers Internet.

### Contrôle

1. Console → Compute Engine → Instances de VM → `clevones-prod` → bouton **SSH**. Un terminal s'ouvre (🖥️ VM).
2. Tapez :

   ```bash
   cat /etc/os-release | head -2
   ```

   Attendu : `PRETTY_NAME="Ubuntu 24.04.x LTS"`.
3. Depuis ☁️ Cloud Shell, `gcloud compute firewall-rules list` ne montre que `clevones-allow-web`, `clevones-allow-ssh-iap` et `default-allow-internal`.

Si le bouton SSH échoue : vérifiez la règle `clevones-allow-ssh-iap` (plage `35.235.240.0/20`, tag `clevones-web`) et que l'API IAP est activée (étape 0). En ligne de commande, l'équivalent est `gcloud compute ssh clevones-prod --zone <ZONE> --tunnel-through-iap`.

---

## Étape 2 — Socle système (🖥️ VM)

Récupérez d'abord une **copie d'installation** du dépôt, dans votre dossier personnel. Les scripts sont toujours lancés depuis cette copie, **jamais** depuis le dossier de l'application (que l'utilisateur `clevones` peut modifier).

Choisissez le commit à déployer sur <https://github.com/clevones11/clevones.com/commits/main> : bouton « copier le SHA complet » (40 caractères) du dernier commit dont la coche CI est verte. Notez-le dans la fiche. Dans la suite : `<SHA>`.

```bash
git clone https://github.com/clevones11/clevones.com.git ~/clevones-install
cd ~/clevones-install
git checkout --detach <SHA>
```

**Avant de lancer le script : ouvrez une SECONDE session SSH** (cliquez une deuxième fois sur **SSH** dans la console) et laissez-la ouverte. Elle sert de secours si un réglage SSH ou pare-feu coupait l'accès. Le script vérifie qu'elle existe avant de toucher à SSH et à ufw.

```bash
cd ~/clevones-install
sudo bash ops/bootstrap/10-system.sh --dry-run
sudo bash ops/bootstrap/10-system.sh --ssh-depuis 35.235.240.0/20
```

Avec l'alternative « clé SSH », remplacez `35.235.240.0/20` par `<VOTRE_IP>/32`, ou omettez l'option (le filtrage reste alors fait par le pare-feu Google Cloud seul). Sur une `e2-small`, ajoutez `--swap 2G`.

Ce que fait le script : mise à jour complète ; correctifs de sécurité automatiques (`unattended-upgrades`, sans redémarrage automatique) ; Node.js 22 LTS (dépôt officiel NodeSource, version contrôlée contre `engines` de `package.json`) ; PostgreSQL 18 (dépôt officiel PGDG) limité à `localhost` ; Nginx, Certbot, Git, curl ; utilisateur système `clevones` sans sudo ni connexion ; SSH durci (`PermitRootLogin no`, `PasswordAuthentication no`, `sshd -t` avant rechargement) ; ufw (entrée refusée sauf 22, 80, 443) ; fail2ban (`sshd`, `nginx-limit-req`, plage IAP jamais bannie).

**Juste après le durcissement SSH**, ouvrez une **troisième** session SSH pour vérifier que l'accès fonctionne toujours, avant de fermer les autres.

**Contrôle** : la dernière ligne est `SOCLE_SYSTEME_OK`, et le récapitulatif montre Ubuntu 24.04, Node.js v22.x, PostgreSQL 18.x, `ufw Status: active` avec 22/80/443, `fail2ban active` avec les prisons `sshd, nginx-limit-req`, et PostgreSQL à l'écoute sur `127.0.0.1:5432` (et `[::1]:5432`) seulement.

Que faire si…

- *« ouvrez d'abord une SECONDE session SSH »* : ouvrez-la, puis relancez.
- *« un redémarrage est demandé »* : en fin de script, `sudo reboot`, attendez une minute, reconnectez-vous.
- *Plus d'accès SSH du tout* : Console → VM → *Se connecter au port série* (activez-le dans *Modifier* si besoin), puis supprimez `/etc/ssh/sshd_config.d/10-clevones-hardening.conf` ou `sudo ufw disable`.
- *Échec d'`apt-get`* : relancez simplement le script (miroir momentanément indisponible).

---

## Étape 3 — Base de données (🖥️ VM)

```bash
cd ~/clevones-install
sudo bash ops/bootstrap/20-database.sh
```

Le script crée le rôle `clevones_app` (ni superutilisateur, ni création de rôles ou de bases) et la base `clevones_prod` dont il est propriétaire (nécessaire à `prisma migrate deploy`). Il génère un mot de passe aléatoire **sur la VM** (`openssl rand -hex 32`), le pose sur le rôle, puis écrit `DATABASE_URL` directement dans `/home/clevones/apps/clevones.com/.env` (mode `600`, propriétaire `clevones`). Le mot de passe n'est jamais affiché ni passé en argument de commande. Relancé, le script garde le mot de passe s'il fonctionne déjà.

**Contrôle** : `BASE_DE_DONNEES_OK`, avec « connexion réussie avec le rôle applicatif » et « accès réseau refusé sur <IP interne>:5432 (attendu) ».

Que faire si… *« la connexion avec le nouveau mot de passe échoue »* : `sudo grep -v '^#' /etc/postgresql/18/main/pg_hba.conf` doit contenir `host all all 127.0.0.1/32 scram-sha-256`.

---

## Étape 4 — Application (🖥️ VM)

```bash
cd ~/clevones-install
sudo bash ops/bootstrap/30-app.sh --sha <SHA>
```

Ce que fait le script :

1. Récupère `https://github.com/clevones11/clevones.com` dans `/home/clevones/apps/clevones.com` et se place **exactement** sur `<SHA>` (refusé s'il n'est pas dans l'historique de `main`).
2. Complète `.env` depuis `.env.example`. Génère sur place, sans les afficher, `AUTH_SECRET` (`openssl rand -base64 48`, 64 caractères) et `MFA_ENCRYPTION_KEY` (`openssl rand -base64 32`, exactement 32 octets en base64 canonique), au format contrôlé par `lib/security/startup-checks.ts` et `lib/auth/mfa-config.ts`. Un secret déjà présent et valide est **conservé** (changer `MFA_ENCRYPTION_KEY` forcerait un ré-enrôlement MFA).
3. Fixe `NODE_ENV=production`, `APP_ORIGIN=https://clevones.com`, `TRUSTED_PROXY_HOPS=1`, `EMAIL_PROVIDER=console` (provisoire, seulement s'il n'est pas déjà choisi), Retire `CSP_REPORT_ONLY` (jamais en production), `TRUST_X_REAL_IP`, `ALLOW_ADMIN_CREATE_IN_PRODUCTION`, les simulations MFA et les drapeaux `X200_*_ENABLED` de l'ancienne console X200 (retirée par T107).
4. `npm ci`, `npx prisma migrate deploy` sur la base neuve, `npm run build` (3 à 10 minutes).
5. Vérifie les secrets (mêmes règles que le démarrage, noms seulement), lance un démarrage d'essai et attend `200` sur `/health`.

**Premier administrateur** :

```bash
sudo bash ops/bootstrap/35-first-admin.sh
```

Il demande e-mail, prénom, nom, puis le mot de passe deux fois. **Rien ne s'affiche pendant la frappe du mot de passe : c'est normal.** Le mot de passe est lu directement au clavier par `scripts/create-admin.ts` (mode brut du terminal) : il n'apparaît ni à l'écran, ni dans l'historique du shell, ni dans la liste des processus. L'autorisation `ALLOW_ADMIN_CREATE_IN_PRODUCTION=true` n'existe que le temps de cette commande. Choisissez une phrase secrète longue, rangée dans un gestionnaire de mots de passe.

**Contrôle** : `APPLICATION_OK <SHA>` (avec « startup-checks : aucun secret faible » et « /health répond 200 »), puis `PREMIER_ADMIN_OK`.

L'avertissement `E-mail notifications are NOT delivered` est **attendu** tant que l'e-mail n'est pas configuré (étape 12) : les demandes de contact restent enregistrées dans `/admin/contacts`.

Que faire si…

- *`Killed` pendant `npm run build`* : mémoire insuffisante. Ajoutez un fichier d'échange (`sudo bash ops/bootstrap/10-system.sh --swap 2G`) ou passez la VM en `e2-medium`, puis relancez 30-app.sh.
- *« le commit n'est pas dans l'historique de main »* : vous avez copié le SHA d'une branche. Prenez-le sur la page `commits/main`.
- *`/health ne répond pas 200`* : les dernières lignes du démarrage sont affichées. `Refusing to start: … AUTH_SECRET` → supprimez la ligne `AUTH_SECRET` de `.env` (`sudo -u clevones nano /home/clevones/apps/clevones.com/.env`) et relancez.

---

## Étape 5 — Service systemd (🖥️ VM)

```bash
cd ~/clevones-install
sudo bash ops/bootstrap/40-service.sh
```

Le script installe [`ops/systemd/clevones-web.service`](../../ops/systemd/clevones-web.service), durci comme au § 7 du runbook : `User=clevones`, `NoNewPrivileges`, `ProtectSystem=strict`, `ProtectHome=read-only`, `PrivateTmp`, écriture limitée à `.data/` et `.next/cache`, `Restart=on-failure`, `EnvironmentFile=.env`, écoute sur `127.0.0.1:3000` seulement.

**Contrôle** :

1. `SERVICE_OK`, avec « processus exécuté par clevones (pas root) » et « Next.js n'écoute que sur 127.0.0.1:3000 ».
2. `sudo systemctl status clevones-web --no-pager` affiche `active (running)`.
3. Redémarrage complet : `sudo reboot`, attendez une minute, reconnectez-vous, puis :

   ```bash
   curl -s http://127.0.0.1:3000/health
   ```

   Attendu : `{"status":"ok","service":"clevones-com"}`.

Que faire si… *`status=226/NAMESPACE`* dans le journal (`sudo journalctl -u clevones-web -n 50 --no-pager`) : un dossier de `ReadWritePaths` manque ; relancez 40-service.sh. *`EROFS` (read-only file system)* : l'application écrit ailleurs que dans `.data/` ou `.next/cache` ; notez le chemin et ouvrez une tâche.

---

## Étape 6 — Nginx, phase HTTP (🖥️ VM)

```bash
cd ~/clevones-install
sudo bash ops/bootstrap/50-nginx.sh
```

Fichiers installés :

- [`ops/nginx/clevones-limits.conf`](../../ops/nginx/clevones-limits.conf) → `/etc/nginx/conf.d/` : zones de limitation (§ 6.2 : 10 req/min sur les connexions, 60 req/min sur `/api/`), `server_tokens off`.
- [`ops/nginx/clevones-proxy.conf`](../../ops/nginx/clevones-proxy.conf) → `/etc/nginx/snippets/` : `X-Forwarded-For $remote_addr` (**écrase** la valeur du client, cohérent avec `TRUSTED_PROXY_HOPS=1`), `X-Real-IP`, `Host`, `X-Forwarded-Proto`.
- [`ops/nginx/clevones.com.conf`](../../ops/nginx/clevones.com.conf) → `/etc/nginx/sites-available/` : HTTP seul (pour obtenir le certificat), limitation sur `/api/`, `/sign-in`, `/admin/login`, `client_max_body_size` 2 Mo par défaut, 11 Mo pour `/api/portal/documents` (plafond 10 Mo) et 6 Mo pour `/api/portal/payments/proof` (plafond 5 Mo), redirection `www` → domaine nu, connexion fermée pour tout autre nom d'hôte (accès par l'IP brute).

`nginx -t` est exécuté avant chaque rechargement ; en cas d'erreur, rien n'est rechargé. Une configuration déjà passée en HTTPS par Certbot n'est jamais écrasée (option `--forcer` documentée dans `--help`) : le script peut être relancé après l'étape 8, il conserve les blocs HTTPS, contrôle alors en HTTPS et affiche `NGINX_HTTPS_OK`. Les contrôles visent toujours le Nginx local (`curl --resolve clevones.com:80:127.0.0.1`, ou `:443` en HTTPS), jamais le DNS public : ils réussissent avant la bascule DNS.

**Contrôle** : `NGINX_HTTP_OK`. Depuis 💻 votre ordinateur, `curl -s -H 'Host: clevones.com' http://<IP_STATIQUE>/health` renvoie `{"status":"ok",…}`.

---

## Étape 7 — DNS chez Squarespace (🔤 navigateur)

1. <https://account.squarespace.com/domains> → `clevones.com` → **DNS** → **DNS Settings**.
2. **Avant toute modification**, faites une **capture d'écran de tous les enregistrements** (et rangez-la avec la fiche). Notez en particulier les enregistrements de l'e-mail Namecheap Private Email : MX `mx1.privateemail.com` et `mx2.privateemail.com`, TXT SPF (`v=spf1 …`), DKIM (`default._domainkey` ou similaire), et `_dmarc` s'il existe.
3. Modifiez **seulement** :
   - l'enregistrement **A** de `@` : `35.187.57.95` → `<IP_STATIQUE>` ;
   - `www` : si c'est un **A**, même changement ; si c'est un **CNAME** vers `clevones.com`, ne le changez pas ;
   - s'il existe un **AAAA** sur `@` ou `www` (adresse IPv6 de l'ancien serveur), supprimez-le : la nouvelle VM n'a pas d'IPv6.
4. **Ne touchez à rien d'autre** : ni MX, ni TXT (SPF, DKIM, DMARC), ni `eroish` (projet séparé, hors périmètre).

**Propagation et TTL.** Chaque enregistrement a une durée de vie en cache (TTL, souvent 1 à 4 heures). Les résolveurs qui ont mémorisé l'ancienne IP la gardent jusqu'à expiration : certains visiteurs voient le nouveau serveur tout de suite, d'autres seulement après le TTL. Rien à faire d'autre qu'attendre.

**Contrôle** (navigateur ou 💻) : <https://dns.google/resolve?name=clevones.com&type=A> contient `"data":"<IP_STATIQUE>"`, et <https://dns.google/resolve?name=www.clevones.com&type=A> aussi (directement ou via le CNAME). <https://dns.google/resolve?name=clevones.com&type=MX> montre toujours `mx1` et `mx2.privateemail.com`. Sinon : attendez le TTL et réessayez ; si c'est toujours l'ancienne IP au bout de 4 heures, revérifiez l'enregistrement chez Squarespace.

---

## Étape 8 — HTTPS (🖥️ VM)

Seulement quand le contrôle DNS de l'étape 7 est bon (Let's Encrypt vérifie le domaine via cette IP).

```bash
sudo certbot --nginx -d clevones.com -d www.clevones.com --redirect
sudo certbot renew --dry-run
systemctl list-timers certbot.timer --no-pager
```

Certbot demande une adresse e-mail et l'acceptation de ses conditions : c'est à vous de répondre. Il ajoute lui-même HTTPS et la redirection HTTP → HTTPS dans `/etc/nginx/sites-available/clevones.com.conf`. **N'ajoutez pas** d'en-tête HSTS ni de CSP dans Nginx : l'application les envoie déjà (avec un nonce par requête).

Let's Encrypt n'envoie plus d'e-mail avant expiration : la surveillance du certificat est faite à l'étape 11.

**Contrôle** (🖥️ VM ou 💻 ordinateur, depuis la copie du dépôt) :

```bash
cd ~/clevones-install
bash ops/bootstrap/60-verify.sh --ip <IP_STATIQUE>
```

Attendu : `CONTROLES_PUBLICS_OK`. Le script vérifie (runbook § 5 et § 13.6) : DNS, `/health` en HTTPS, redirections HTTP → HTTPS et `www` → domaine nu, certificat valable plus de 14 jours, `Strict-Transport-Security`, `Content-Security-Policy` **bloquante** (et **aucune** `Content-Security-Policy-Report-Only`), `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, en-tête `Server` sans version, `Cache-Control: no-store` sur `/admin/login`, et les pages FR et EN principales.

Que faire si… *certbot : « Timeout during connect »* : le port 80 n'est pas joignable (règle `clevones-allow-web`, ufw) ou le DNS pointe encore ailleurs. *`Content-Security-Policy-Report-Only` présente* : `grep -n CSP_REPORT_ONLY /home/clevones/apps/clevones.com/.env` doit être vide ; relancez 30-app.sh avec le même SHA.

---

## Étape 9 — Recette (🌐 navigateur, 📱 téléphone)

Cochez chaque ligne dans la fiche.

1. `https://clevones.com/health` → `{"status":"ok","service":"clevones-com"}`.
2. Pages FR : accueil, Solutions, Contact, Mentions légales, Confidentialité. Pages EN : `/en`, About, Privacy, Legal notice. Aucun texte manquant, aucune erreur.
3. Formulaire **« Demander un devis »** : envoyez une demande de test (nom « TEST RECETTE »). Elle doit apparaître dans `https://clevones.com/admin/contacts`. Clôturez-la puis supprimez-la.
4. **Connexion admin** : `https://clevones.com/admin/login` avec le compte de l'étape 4. L'**enrôlement MFA est forcé** : scannez le QR code avec une application d'authentification (Google Authenticator, Aegis, 1Password…), saisissez le code.
5. **Codes de secours** : notez-les sur papier ou dans un gestionnaire de mots de passe, **hors de l'ordinateur** qui sert à se connecter (procédure : `docs/ADMIN_MFA.md`). Déconnectez-vous puis reconnectez-vous avec un code TOTP.
6. **Téléphone, navigation privée** : accueil, menu, formulaire de contact, bascule FR/EN. Affichage correct, pas d'alerte de certificat.

**Contrôle** : les six lignes sont cochées. Sinon : `sudo journalctl -u clevones-web -n 100 --no-pager` (🖥️) montre l'erreur ; elle ne contient ni mot de passe ni secret.

---

## Étape 10 — Sauvegardes dès le premier jour

Ce qui est sauvegardé chaque jour à 02:15 UTC : la base `clevones_prod` (dump PostgreSQL vérifié) et le dossier `.data/` (documents privés, preuves de paiement). Les deux sont **chiffrés** avec votre clé publique GPG, puis copiés dans un **bucket Cloud Storage dédié**. La clé privée ne va **jamais** sur la VM : un voleur de la VM ou du bucket ne peut rien lire. Base : `docs/BACKUPS.md` et § 10 du runbook.

### 10.1 Clé de chiffrement (💻 ordinateur)

Installez GnuPG : Linux `sudo apt install gnupg` ; macOS [GPG Suite](https://gpgtools.org) ou `brew install gnupg` ; Windows [Gpg4win](https://gpg4win.org) (terminal « Kleopatra » ou PowerShell).

```bash
gpg --quick-generate-key "Sauvegardes clevones.com" rsa4096 encrypt never
gpg --armor --export "Sauvegardes clevones.com" > clevones-sauvegarde-publique.asc
gpg --fingerprint "Sauvegardes clevones.com"
gpg --armor --export-secret-keys "Sauvegardes clevones.com" > clevones-sauvegarde-PRIVEE.asc
```

GPG demande une **phrase de passe** : longue, rangée dans le gestionnaire de mots de passe. Copiez `clevones-sauvegarde-PRIVEE.asc` sur **deux** supports hors ligne (clé USB rangée au bureau, une autre ailleurs), puis supprimez-le de l'ordinateur. **Sans cette clé privée et sa phrase de passe, aucune sauvegarde n'est lisible.** Notez l'empreinte (40 caractères) dans la fiche.

### 10.2 Bucket et droits (☁️ Cloud Shell)

Le nom du bucket est unique au monde : ajoutez un suffixe, par exemple `clevones-prod-sauvegardes-7k2q`. Dans la suite : `<BUCKET>`.

```bash
gcloud storage buckets create gs://<BUCKET> --location=EU \
  --uniform-bucket-level-access --public-access-prevention
gcloud storage buckets update gs://<BUCKET> --versioning --soft-delete-duration=30d

cat > cycle-de-vie.json <<'EOF'
{"lifecycle": {"rule": [
  {"action": {"type": "Delete"}, "condition": {"age": 400, "isLive": true}},
  {"action": {"type": "Delete"}, "condition": {"daysSinceNoncurrentTime": 30}}
]}}
EOF
gcloud storage buckets update gs://<BUCKET> --lifecycle-file=cycle-de-vie.json

# Le compte de service de la VM peut CRÉER des objets, rien d'autre (ni lire, ni supprimer, ni remplacer).
gcloud storage buckets add-iam-policy-binding gs://<BUCKET> \
  --member=serviceAccount:clevones-vm@<PROJET>.iam.gserviceaccount.com \
  --role=roles/storage.objectCreator
```

Le même contenu que `cycle-de-vie.json` est versionné dans [`ops/gcs/sauvegardes-cycle-de-vie.json`](../../ops/gcs/sauvegardes-cycle-de-vie.json) : sauvegardes gardées 400 jours, versions remplacées 30 jours. `--location=EU` place les copies dans plusieurs régions européennes, à l'écart d'une panne de la région de la VM.

**Rétention.** Le bucket est **versionné** et la **suppression réversible** (*soft delete*) garde 30 jours tout objet supprimé ou remplacé. Le verrou de conservation de bucket (*Bucket Lock*) n'est pas utilisé : Cloud Storage ne permet pas de le combiner avec le versioning. De toute façon, la VM ne peut ni supprimer ni remplacer un objet (`objectCreator`).

### 10.3 Installer et lancer (🖥️ VM)

Envoyez la clé **publique** sur la VM : dans la fenêtre SSH de la console, bouton **Importer un fichier** (*UPLOAD FILE*) en haut de la fenêtre → `clevones-sauvegarde-publique.asc` (elle arrive dans votre dossier personnel).

```bash
cd ~/clevones-install
sudo bash ops/bootstrap/70-backups.sh --bucket <BUCKET> --cle-publique ~/clevones-sauvegarde-publique.asc
```

Le script refuse un fichier qui contiendrait une clé privée, affiche l'empreinte (comparez-la avec celle de 10.1), écrit `/etc/clevones/backup.conf` (sans secret), installe une copie **root** des scripts dans `/usr/local/lib/clevones/` (jamais exécutés depuis le dossier de l'application), les unités [`ops/systemd/clevones-backup.service`](../../ops/systemd/clevones-backup.service) et [`ops/systemd/clevones-backup.timer`](../../ops/systemd/clevones-backup.timer), active le timer, puis lance **une première sauvegarde avec test de restauration** dans une base temporaire (supprimée ensuite).

Les sauvegardes en clair restent sur la VM dans `/var/backups/clevones.com` (root, mode `700`), 14 dernières seulement, hors de portée de l'utilisateur `clevones`. Le modèle T011 `ops/systemd/clevones-postgres-backup.*` **n'est pas** utilisé sur ce serveur.

**Contrôle VM** : `SAUVEGARDES_OK`, avec `RESTORE_TEST_OK`, `TEMP_DB_DROPPED=…`, trois lignes `ENVOI_OK gs://<BUCKET>/clevones.com/<STAMP>/…` et le prochain déclenchement du timer.

### 10.4 Contrôle hors de Google Cloud (💻 ordinateur) — obligatoire

C'est ce test qui prouve qu'une sauvegarde est récupérable **même si le projet Google Cloud disparaît**, comme l'ancien.

1. Console → *Cloud Storage* → `<BUCKET>` → `clevones.com/` → dossier `<STAMP>` le plus récent → téléchargez les trois fichiers (`clevones_prod.dump.gpg`, `data.tar.gz.gpg`, `MANIFEST.sha256`).
2. Dans ce dossier :

   ```bash
   gpg --output clevones_prod.dump --decrypt clevones_prod.dump.gpg
   gpg --output data.tar.gz --decrypt data.tar.gz.gpg
   sha256sum -c MANIFEST.sha256
   ```

   (Windows PowerShell, à la place de la dernière ligne : `Get-FileHash clevones_prod.dump, data.tar.gz` et comparez avec `MANIFEST.sha256`.)
3. Attendu : `clevones_prod.dump: OK` et `data.tar.gz: OK`. Comme ce dump est celui qui vient d'être restauré avec succès sur la VM, la chaîne complète est prouvée.
4. Supprimez les fichiers **déchiffrés** ; gardez les `.gpg`.

**Copie hebdomadaire hors de Google Cloud.** Chaque semaine, téléchargez le dossier `<STAMP>` le plus récent (fichiers `.gpg` + `MANIFEST.sha256`) sur un disque externe, ou un autre stockage indépendant de Google. Les fichiers restent chiffrés. Gardez au moins les quatre dernières semaines. La perte de l'ancien projet a montré qu'une sauvegarde rangée **dans le même compte** disparaît avec lui.

**Test de restauration mensuel** (🖥️ VM) :

```bash
sudo /usr/local/lib/clevones/clevones-backup.sh --restore-test
```

Notez date et résultat dans la fiche.

Que faire si… *`ENVOI … refusé (HTTP 403)`* : le rôle `objectCreator` manque (10.2) ou la VM n'a pas la portée `cloud-platform` (arrêtez la VM → *Modifier* → *Champs d'application de l'accès* → *Autoriser l'accès complet à l'ensemble des API Cloud* → démarrez). *Échec du timer* : `sudo journalctl -u clevones-backup -n 50 --no-pager`.

**Complément optionnel** : un instantané planifié du disque (Console → Compute Engine → *Instantanés* → *Créer une programmation d'instantanés*, quotidien, 7 jours) accélère une remise en route, mais reste dans le même projet : il ne remplace pas 10.4.

---

## Étape 11 — Surveillance minimale (🌐 console)

1. **Disponibilité** : Console → *Monitoring* (active l'API la première fois) → *Tests de disponibilité* → *Créer* :
   - protocole HTTPS, hôte `clevones.com`, chemin `/health`, fréquence 5 minutes ;
   - validation de la réponse : contient `"status":"ok"` ;
   - cocher la vérification du certificat SSL ;
   - alerte : nouveau canal de notification **e-mail** vers l'adresse surveillée.
   Puis *Canaux de notification* → envoyer un **test** et vérifier sa réception.
2. **Certificat** : *Alertes* → *Créer une règle* → métrique *Uptime check → Time until SSL certificate expires* (`uptime_check/time_until_ssl_cert_expires`), condition **inférieure à 14 jours**, même canal e-mail.
3. **Budget** : déjà en place (étape 0).
4. **Espace disque** : installer l'agent Ops (🖥️ VM) pour remonter le pourcentage de disque utilisé :

   ```bash
   curl -sSO https://dl.google.com/cloudagents/add-google-cloud-ops-agent-repo.sh
   less add-google-cloud-ops-agent-repo.sh   # lisez-le avant de l'exécuter
   sudo bash add-google-cloud-ops-agent-repo.sh --also-install
   ```

   Il a besoin de deux rôles pour le compte de service (☁️) :

   ```bash
   gcloud projects add-iam-policy-binding <PROJET> --member=serviceAccount:clevones-vm@<PROJET>.iam.gserviceaccount.com --role=roles/monitoring.metricWriter
   gcloud projects add-iam-policy-binding <PROJET> --member=serviceAccount:clevones-vm@<PROJET>.iam.gserviceaccount.com --role=roles/logging.logWriter
   ```

   Puis une règle d'alerte sur *VM Instance → Disk → Disk utilization* (`agent.googleapis.com/disk/percent_used`), seuil **90 %**, même canal. Sans agent, contrôle manuel hebdomadaire : `df -h /` (🖥️) doit rester sous 90 %.
5. **Sauvegardes** (avec l'agent Ops) : alerte sur les journaux contenant `ÉCHEC_SAUVEGARDE` ou `clevones-backup.service: Failed`. Sans agent, contrôle hebdomadaire : `sudo cat /var/backups/clevones.com/DERNIERE_SAUVEGARDE_OK` doit dater de moins de 36 heures.

**Contrôle** : e-mail de test reçu ; le test de disponibilité est vert ; arrêter le service une minute (`sudo systemctl stop clevones-web`, puis `start`) déclenche une alerte dans les minutes qui suivent.

---

## Étape 12 — Plus tard (non exécuté maintenant)

### E-mail transactionnel (§ 15 du runbook)

Les demandes de contact sont déjà enregistrées ; l'e-mail ne sert qu'à **notifier**. Pour l'activer avec Resend ou Brevo :

- **Un seul enregistrement SPF** par nom. Le domaine en a déjà un pour Namecheap Private Email. **Relevez-le d'abord** :

  ```bash
  dig +short TXT clevones.com | grep spf1
  ```

  (ou <https://dns.google/resolve?name=clevones.com&type=TXT>). Il faudra **fusionner** l'`include` du fournisseur dans cet enregistrement, par exemple `v=spf1 include:spf.privateemail.com include:<celui du fournisseur> ~all` (en reprenant exactement l'existant), **jamais** créer un second `v=spf1` : deux enregistrements SPF invalident les deux, et l'e-mail actuel serait aussi touché.
- DKIM du fournisseur : un nouveau nom propre au fournisseur, sans toucher à celui de Namecheap.
- Puis variables `EMAIL_PROVIDER`, `EMAIL_API_KEY`, `EMAIL_FROM`, `CONTACT_NOTIFICATION_TO` dans `.env` (`sudo -u clevones nano /home/clevones/apps/clevones.com/.env`) et `sudo systemctl restart clevones-web`. Tests : runbook § 15.

### Cloudflare (décision S2)

Option décrite au § 14 du runbook (masque l'IP, absorbe les attaques, mais déchiffre le trafic). Si elle est retenue : `TRUSTED_PROXY_HOPS=1` ne change pas, ajouter `real_ip` pour les plages Cloudflare, et limiter les règles `clevones-allow-web` et ufw à ces plages.

### `eroish.clevones.com` sur la même VM

Projet séparé (autre dépôt). L'installation le permet sans rien casser :

- **utilisateur système séparé** (`eroish`, sans sudo), son propre dossier et son `.env` (mode `600`) ;
- **base séparée** avec son propre rôle (sur le modèle de 20-database.sh, autres noms) : `clevones_app` n'y a aucun accès ;
- **service systemd séparé** sur un autre port local (ex. `127.0.0.1:3001`) ;
- **bloc Nginx séparé** (`/etc/nginx/sites-available/eroish.clevones.com.conf`, `server_name eroish.clevones.com`), avec ses propres zones de limitation ; puis `sudo certbot --nginx -d eroish.clevones.com` ;
- DNS : enregistrement A `eroish` → `<IP_STATIQUE>` chez Squarespace ;
- sauvegarde : ajouter sa base au plan de l'étape 10 (tâche à part).

---

## Mettre à jour l'application plus tard

1. Choisissez le nouveau `<SHA>` sur `commits/main` (CI verte).
2. 🖥️ VM :

   ```bash
   cd ~/clevones-install
   git fetch origin && git checkout --detach <SHA>
   sudo bash ops/bootstrap/30-app.sh --sha <SHA>
   ```

   En mise à jour, le script fait d'abord une sauvegarde locale de la base, arrête le service (site indisponible quelques minutes), applique migrations et construction, puis redémarre et vérifie `/health`.
3. `bash ops/bootstrap/60-verify.sh`, puis notez le SHA et la date dans la fiche.

## Références

- Durcissement détaillé : `docs/security/PRODUCTION-HARDENING.md`
- Sauvegardes : `docs/BACKUPS.md` · MFA : `docs/ADMIN_MFA.md` · Secrets : `docs/SECRETS.md`
- Historique de l'ancien serveur : `DEPLOYMENT.md`
