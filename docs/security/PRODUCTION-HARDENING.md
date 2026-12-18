# Runbook — durcissement de la production

Tâche X200 : T086. **Documentation uniquement.** Rien dans ce document n'a été exécuté sur la VM. Chaque commande est à lancer par le propriétaire, dans l'ordre, après lecture.

## Contexte connu

**Ancien serveur SUPPRIMÉ (12/2026)** : projet GCP `clevonegroup`, VM `clevones-serveur` (`europe-west1-b`, IP `35.187.57.95`), PM2 `clevones-com`, PostgreSQL 15.19. Rien n'en est récupérable.

**Nouveau serveur** : installé selon [`docs/deploy/NOUVEAU-SERVEUR.md`](../deploy/NOUVEAU-SERVEUR.md) (T094), qui applique ce runbook dès la première minute avec les scripts `ops/bootstrap/`. Valeurs propres à l'installation : [`docs/deploy/FICHE-SERVEUR.md`](../deploy/FICHE-SERVEUR.md).

| Élément | Nouveau serveur | Source |
|---|---|---|
| VM, projet, zone, IP | À RENSEIGNER | fiche serveur |
| Système | Ubuntu 24.04 LTS | guide, étape 1 |
| Application | `/home/clevones/apps/clevones.com`, service systemd `clevones-web` (option A du § 7) | `ops/systemd/clevones-web.service` |
| Proxy | Nginx devant Next.js | `ops/nginx/` |
| PostgreSQL | 18 (dépôt PGDG), `localhost` seulement | `ops/bootstrap/10-system.sh` |
| Accès SSH | IAP recommandé (port 22 limité à `35.235.240.0/20`) | guide, étape 1 |
| Plafonds de téléversement | documents 10 Mo, preuves de paiement 5 Mo | `app/api/portal/**` |

Les commandes ci-dessous supposent Debian ou Ubuntu (`apt`, `ufw`).

Règles générales :

- Garder une **seconde session SSH ouverte** pendant toute modification SSH ou pare-feu.
- Avant toute modification d'un fichier de configuration : `sudo cp -a <fichier> <fichier>.bak-$(date -u +%Y%m%dT%H%M%SZ)`.
- Tester avant de recharger : `sudo sshd -t`, `sudo nginx -t`. Sur Ubuntu 24.04, ssh est activé par socket : tant qu'aucune connexion SSH n'est arrivée, `/run/sshd` n'existe pas et `sshd -t` échoue (« Missing privilege separation directory »). Créez-le d'abord : `sudo install -d -m 0755 /run/sshd`.
- Ne jamais coller de secret dans un ticket, une PR ou un terminal partagé.

## 0. Ordre recommandé

**Nouveau serveur** : suivre l'ordre de [`docs/deploy/NOUVEAU-SERVEUR.md`](../deploy/NOUVEAU-SERVEUR.md) (SSH, pare-feu, fail2ban et mises à jour avant toute exposition ; base ; application ; service ; Nginx ; DNS ; TLS ; sauvegardes avant la mise en production).

**Serveur déjà en service** :

1. Sauvegarde PostgreSQL vérifiée (§ 10), **avant tout**.
2. Nginx, en-têtes client (§ 6.1) : X-Forwarded-For doit être **écrasé** avant que l'application lui fasse confiance (`TRUSTED_PROXY_HOPS=1`, § 13 étape 4). Puis limitation de débit (§ 6.2) et taille des requêtes (§ 6.3).
3. Déploiement (§ 13) : migrations additives, `TRUSTED_PROXY_HOPS=1`, enrôlement MFA.
4. SSH (§ 1), puis pare-feu (§ 2), puis fail2ban (§ 3).
5. Mises à jour automatiques (§ 4), TLS (§ 5).
6. Service Node durci (§ 7), PostgreSQL (§ 8).
7. Surveillance (§ 11), rotation des secrets (§ 12).
8. Décision S2 : Cloudflare (§ 14).

(Version précédente de cette liste : le déploiement (§ 13), qui pose `TRUSTED_PROXY_HOPS=1`, passait avant Nginx (§ 6), alors que le § 13 exige le § 6.1 d'abord. Corrigé par T094.)

## 1. SSH

Vérification :

```bash
sudo sshd -T | grep -Ei '^(port|permitrootlogin|passwordauthentication|kbdinteractiveauthentication|pubkeyauthentication|allowusers|maxauthtries)'
```

Attendu : `permitrootlogin no`, `passwordauthentication no`, `kbdinteractiveauthentication no`, `pubkeyauthentication yes`, `allowusers clevones`. Noter le port affiché : c'est le port SSH documenté.

Sur GCP, la connexion passe souvent par OS Login ou les clés de métadonnées du projet : vérifier avant de restreindre `AllowUsers`.

**Nouveau serveur** : ne pas mettre `AllowUsers clevones`. L'utilisateur `clevones` n'a ni shell ni connexion SSH (il exécute seulement l'application) et, avec OS Login, le nom d'utilisateur SSH vient du compte Google. `ops/bootstrap/10-system.sh` pose les autres réglages ci-dessous ; le port 22 est restreint à la plage IAP dans le pare-feu Google Cloud.

```bash
gcloud compute instances describe clevones-serveur --zone europe-west1-b --format='value(metadata.items)'
```

Correction (fichier dédié, ne touche pas `sshd_config` d'origine) :

```bash
sudo tee /etc/ssh/sshd_config.d/10-clevones-hardening.conf >/dev/null <<'EOF'
PermitRootLogin no
PasswordAuthentication no
KbdInteractiveAuthentication no
PubkeyAuthentication yes
AllowUsers clevones
MaxAuthTries 3
LoginGraceTime 30
X11Forwarding no
EOF
sudo install -d -m 0755 /run/sshd
sudo sshd -t && sudo systemctl try-reload-or-restart ssh
```

`try-reload-or-restart` recharge ssh s'il tourne et ne fait rien sinon (activation par socket : sshd lira la configuration à la prochaine connexion). `ops/bootstrap/10-system.sh` fait la même chose.

Puis, **depuis la seconde session**, ouvrir une nouvelle connexion SSH pour confirmer l'accès avant de fermer la première.

## 2. Pare-feu

Deux couches : le pare-feu VPC de GCP (en amont) et `ufw` sur la VM.

Vérification :

```bash
gcloud compute firewall-rules list --format='table(name,direction,sourceRanges.list(),allowed[].map().firewall_rule().list(),targetTags.list())'
sudo ufw status verbose
sudo ss -ltnp
```

Attendu : seuls le port SSH, 80 et 443 sont joignables depuis Internet. `ss` ne doit montrer **aucune** écoute PostgreSQL (5432) ni Next.js (3000) sur `0.0.0.0` ou `[::]`.

Correction `ufw` (remplacer `22` par le port SSH relevé au § 1) :

```bash
sudo ufw default deny incoming
sudo ufw default allow outgoing
sudo ufw allow 22/tcp
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw enable
sudo ufw status numbered
```

Correction GCP : supprimer toute règle qui ouvre 5432 ou 3000 (`gcloud compute firewall-rules delete <nom>`), après lecture de la liste ci-dessus. Restreindre la règle SSH à vos IP ou à la plage IAP de Google (`35.235.240.0/20`) si vous utilisez `gcloud compute ssh --tunnel-through-iap`.

## 3. fail2ban

Vérification :

```bash
systemctl is-active fail2ban && sudo fail2ban-client status
```

Correction :

```bash
sudo apt-get update && sudo apt-get install -y fail2ban
sudo tee /etc/fail2ban/jail.d/clevones.local >/dev/null <<'EOF'
[DEFAULT]
bantime = 1h
findtime = 10m
maxretry = 5
backend = systemd

[sshd]
enabled = true

[nginx-limit-req]
enabled = true
backend = auto
port = http,https
logpath = /var/log/nginx/error.log
maxretry = 10
EOF
sudo systemctl enable --now fail2ban
sudo fail2ban-client status sshd
sudo fail2ban-client status nginx-limit-req
```

La prison `nginx-limit-req` bannit les IP qui dépassent souvent les limites du § 6.

## 4. Mises à jour de sécurité automatiques

Vérification :

```bash
systemctl is-enabled unattended-upgrades; apt-config dump | grep -E 'Unattended-Upgrade::(Allowed-Origins|Origins-Pattern)|APT::Periodic'
```

Correction :

```bash
sudo apt-get install -y unattended-upgrades
sudo dpkg-reconfigure -plow unattended-upgrades
sudo unattended-upgrade --dry-run --debug 2>&1 | tail -20
```

Garder `Unattended-Upgrade::Automatic-Reboot "false";` : un redémarrage de la VM se planifie à la main.

## 5. TLS (Let's Encrypt)

Vérification :

```bash
sudo certbot certificates
systemctl list-timers | grep -E 'certbot|snap.certbot'
curl -sI http://clevones.com | head -3
echo | openssl s_client -connect clevones.com:443 -servername clevones.com 2>/dev/null | openssl x509 -noout -dates
```

Attendu : certificat valide, timer de renouvellement actif, `301` de HTTP vers HTTPS.

Correction :

```bash
sudo apt-get install -y certbot python3-certbot-nginx
sudo certbot --nginx -d clevones.com -d www.clevones.com --redirect
sudo certbot renew --dry-run
```

HSTS : l'application envoie `Strict-Transport-Security: max-age=31536000; includeSubDomains` en production (pas de `preload`, décision S1). Ne **pas** ajouter un second en-tête HSTS dans Nginx. Avant d'activer `includeSubDomains`, vérifier que **tous** les sous-domaines de `clevones.com` répondent en HTTPS.

## 6. Reverse proxy Nginx

Vérification :

```bash
sudo nginx -T 2>/dev/null | grep -nE 'server_name|proxy_pass|proxy_set_header|limit_req|client_max_body_size|real_ip'
```

### 6.1 IP client (cohérent avec `TRUSTED_PROXY_HOPS`)

L'application ne fait plus confiance au premier saut de `X-Forwarded-For` (constat E3). Nginx doit **écraser** l'en-tête avec l'adresse réelle, puis l'application lit le saut le plus à droite (`TRUSTED_PROXY_HOPS=1`).

Dans le bloc `location /` qui fait `proxy_pass` vers Next.js :

```nginx
proxy_set_header Host              $host;
proxy_set_header X-Real-IP         $remote_addr;
proxy_set_header X-Forwarded-For   $remote_addr;   # écrase, n'ajoute pas
proxy_set_header X-Forwarded-Proto $scheme;
```

Et dans `.env` de l'application (hors Git) :

```bash
TRUSTED_PROXY_HOPS=1
```

Sans proxy configuré ainsi, laisser `TRUSTED_PROXY_HOPS` vide. Next.js ajoute lui-même l'adresse du pair quand l'en-tête est absent : sans Nginx qui l'écrase, toutes les requêtes sembleraient venir de `127.0.0.1` et partageraient le même quota.

Ne **pas** utiliser `$proxy_add_x_forwarded_for` : il conserve la valeur envoyée par le client. Avec Cloudflare (§ 14), ajouter le module `real_ip` décrit plus bas ; `$remote_addr` devient alors l'IP du visiteur et le réglage reste `TRUSTED_PROXY_HOPS=1`.

### 6.2 Limitation de débit en amont

Dans le contexte `http` (`/etc/nginx/conf.d/clevones-limits.conf`) :

```nginx
limit_req_zone $binary_remote_addr zone=clevones_auth:10m rate=10r/m;
limit_req_zone $binary_remote_addr zone=clevones_api:10m  rate=60r/m;
limit_req_status 429;
```

Dans le `server` HTTPS, avant `location /` :

```nginx
location = /admin/login      { limit_req zone=clevones_auth burst=10 nodelay; proxy_pass http://127.0.0.1:3000; include /etc/nginx/snippets/clevones-proxy.conf; }
location ^~ /admin/login/    { limit_req zone=clevones_auth burst=10 nodelay; proxy_pass http://127.0.0.1:3000; include /etc/nginx/snippets/clevones-proxy.conf; }
location = /sign-in          { limit_req zone=clevones_auth burst=10 nodelay; proxy_pass http://127.0.0.1:3000; include /etc/nginx/snippets/clevones-proxy.conf; }
location ^~ /sign-in/        { limit_req zone=clevones_auth burst=10 nodelay; proxy_pass http://127.0.0.1:3000; include /etc/nginx/snippets/clevones-proxy.conf; }
location ^~ /api/            { limit_req zone=clevones_api  burst=30 nodelay; proxy_pass http://127.0.0.1:3000; include /etc/nginx/snippets/clevones-proxy.conf; }
```

`/etc/nginx/snippets/clevones-proxy.conf` contient les quatre `proxy_set_header` du § 6.1. Les connexions (server actions) sont des POST sur `/admin/login`, `/admin/login/mfa`, `/sign-in` et `/sign-in/mfa` : elles sont couvertes. Le burst laisse passer le chargement normal de la page.

### 6.3 Taille des requêtes

```nginx
client_max_body_size 2m;   # défaut du server

location = /api/portal/documents {          # 10 Mo + enveloppe multipart
    client_max_body_size 11m;
    limit_req zone=clevones_api burst=30 nodelay;
    proxy_pass http://127.0.0.1:3000;
    include /etc/nginx/snippets/clevones-proxy.conf;
}
location = /api/portal/payments/proof {     # 5 Mo + enveloppe multipart
    client_max_body_size 6m;
    limit_req zone=clevones_api burst=30 nodelay;
    proxy_pass http://127.0.0.1:3000;
    include /etc/nginx/snippets/clevones-proxy.conf;
}
```

Puis :

```bash
sudo nginx -t && sudo systemctl reload nginx
head -c 3000000 /dev/zero > /tmp/too-big.bin
curl -s -o /dev/null -w '%{http_code}\n' -X POST --data-binary @/tmp/too-big.bin https://clevones.com/api/initiative-submission   # attendu : 413
rm /tmp/too-big.bin
```

### 6.4 Ce que Nginx ne doit pas faire

- Pas de `add_header Content-Security-Policy` : la CSP contient un nonce par requête, posé par l'application.
- Pas de cache Nginx (`proxy_cache`) sur `/admin`, `/portal`, `/api`, `/sign-in` : l'application y envoie `Cache-Control: no-store`.

## 7. Processus Node

Aujourd'hui : PM2 `clevones-com`. Cible : utilisateur non root, service systemd durci. Deux options.

Vérification :

```bash
ps -o user=,pid=,cmd= -C node
pm2 pid clevones-com
systemctl list-units --type=service | grep -Ei 'pm2|clevones'
```

Attendu : l'utilisateur affiché n'est **pas** `root`.

**Option A (recommandée) — service systemd dédié, PM2 retiré.** Fichier `/etc/systemd/system/clevones-web.service` :

```ini
[Unit]
Description=clevones.com (Next.js)
After=network-online.target postgresql.service
Wants=network-online.target

[Service]
Type=simple
User=clevones
Group=clevones
WorkingDirectory=/home/clevones/apps/clevones.com
EnvironmentFile=/home/clevones/apps/clevones.com/.env
Environment=NODE_ENV=production PORT=3000 HOSTNAME=127.0.0.1
ExecStart=/usr/bin/env node node_modules/next/dist/bin/next start --hostname 127.0.0.1 --port 3000
Restart=on-failure
RestartSec=5

NoNewPrivileges=true
ProtectSystem=strict
ProtectHome=read-only
ReadWritePaths=/home/clevones/apps/clevones.com/.data /home/clevones/apps/clevones.com/.next/cache
PrivateTmp=true
PrivateDevices=true
ProtectKernelTunables=true
ProtectKernelModules=true
ProtectControlGroups=true
RestrictSUIDSGID=true
LockPersonality=true
RestrictAddressFamilies=AF_INET AF_INET6 AF_UNIX AF_NETLINK
CapabilityBoundingSet=
UMask=0077

[Install]
WantedBy=multi-user.target
```

Bascule (fenêtre de maintenance courte) :

```bash
sudo systemd-analyze verify /etc/systemd/system/clevones-web.service
pm2 stop clevones-com
sudo systemctl daemon-reload && sudo systemctl enable --now clevones-web
curl -fsS http://127.0.0.1:3000/health
systemd-analyze security clevones-web | tail -1
# si tout va bien : pm2 delete clevones-com && pm2 save
# retour arrière : sudo systemctl disable --now clevones-web && pm2 start clevones-com
```

`ReadWritePaths` : `.data/` (documents privés, preuves) et `.next/cache` (cache d'images Next.js). Si `PRIVATE_DOCUMENT_ROOT` pointe ailleurs, l'ajouter.

**Option B — garder PM2.** Ajouter les mêmes directives `NoNewPrivileges`, `ProtectSystem=strict`, `ProtectHome=read-only`, `ReadWritePaths=… /home/clevones/.pm2`, `PrivateTmp` dans un override de l'unité générée par `pm2 startup` :

```bash
sudo systemctl edit pm2-clevones
```

## 8. PostgreSQL

Vérification :

```bash
psql -V
sudo -u postgres psql -Atc 'SELECT version();'
sudo -u postgres psql -Atc 'SHOW listen_addresses;'
sudo ss -ltnp | grep 5432
sudo -u postgres psql -c '\du'
sudo grep -vE '^\s*(#|$)' "$(sudo -u postgres psql -Atc 'SHOW hba_file;')"
```

Attendu : `listen_addresses` = `localhost` (ou `127.0.0.1`) ; le rôle applicatif (celui de `DATABASE_URL`) **sans** `Superuser`, `Create role`, `Create DB` ; `pg_hba.conf` en `scram-sha-256`, pas de `trust` hors socket local du compte `postgres`.

Mettre à jour la ligne « Version PostgreSQL production » de `DEPLOYMENT.md` avec le résultat de `psql -V` et de `SELECT version()`.

Correction (remplacer `clevones_app` par le nom réel du rôle) :

```bash
sudo -u postgres psql -c "ALTER SYSTEM SET listen_addresses = 'localhost';"
sudo -u postgres psql -c "ALTER SYSTEM SET password_encryption = 'scram-sha-256';"
sudo -u postgres psql -c 'ALTER ROLE clevones_app NOSUPERUSER NOCREATEROLE NOCREATEDB;'
sudo -u postgres psql -c '\password clevones_app'     # mot de passe fort, saisi au clavier
sudo systemctl restart postgresql                    # listen_addresses exige un redémarrage
```

Le nouveau mot de passe va ensuite dans `DATABASE_URL` (`.env` de la VM), puis redémarrage du service applicatif. `prisma migrate deploy` a besoin de créer des tables : le rôle applicatif doit rester propriétaire du schéma `public`, sans être superutilisateur.

PostgreSQL 15 est maintenu jusqu'en novembre 2027. Prévoir une montée de version majeure (la CI tourne en 18) dans une tâche dédiée, avec sauvegarde et restauration testées.

## 9. Fichiers et répertoires

```bash
ls -ld /home/clevones/apps/clevones.com/.data /home/clevones/apps/clevones.com/.data/* /home/clevones/apps/clevones.com/.env
```

Attendu : `.env` en `600`, `.data` et sous-dossiers en `700`, propriétaire `clevones`.

```bash
chmod 600 /home/clevones/apps/clevones.com/.env
chmod 700 /home/clevones/apps/clevones.com/.data /home/clevones/apps/clevones.com/.data/*
```

## 10. Sauvegardes

Procédure existante : `docs/BACKUPS.md` (scripts T004/T011). Compléments :

- **Chiffrement** avant copie hors VM, avec une clé publique dont la clé privée reste hors de la VM :

  ```bash
  gpg --encrypt --recipient <empreinte-de-la-clé-de-sauvegarde> --output clevones_prod.dump.gpg clevones_prod.dump
  ```

- **Copie hors VM** : bucket GCS dédié, versionné, avec verrou de rétention, et un compte de service limité à `roles/storage.objectCreator` sur ce bucket (pas de suppression).

  ```bash
  gcloud storage cp clevones_prod.dump.gpg SHA256SUMS gs://<bucket-sauvegardes>/<STAMP>/
  ```

- **Test de restauration mensuel** (base temporaire uniquement) :

  ```bash
  bash scripts/verify-backup.sh --dump <chemin>/clevones_prod.dump --restore-test --temp-db clevones_restore_test_<stamp>
  ```

  Noter la date et le résultat dans `docs/BACKUPS.md`.

## 11. Surveillance et alertes

Requêtes de comptage (aucune métadonnée, aucune IP) à exécuter par un opérateur habilité :

```sql
SELECT action, count(*) FROM "AuditLog"
WHERE "createdAt" > now() - interval '15 minutes'
  AND action IN ('AUTH_LOGIN_FAILURE', 'ACCOUNT_LOCKED', 'MFA_LOGIN_FAILED', 'MFA_STEP_UP_FAILED')
GROUP BY action;
```

| Alerte | Condition proposée |
|---|---|
| Verrouillages de compte | `ACCOUNT_LOCKED` ≥ 1 sur un compte ADMIN/SUPER_ADMIN, ou ≥ 5 en 15 min au total |
| Vague d'échecs de connexion | `AUTH_LOGIN_FAILURE` > 30 en 15 min |
| Espace disque | `df -P /` ≥ 90 % (alerte), ≥ 95 % (critique) |
| Expiration du certificat | moins de 14 jours (`openssl x509 -checkend 1209600`) |

```bash
df -P / | awk 'NR==2 {print $5}'
echo | openssl s_client -connect clevones.com:443 -servername clevones.com 2>/dev/null | openssl x509 -noout -checkend 1209600 && echo "certificat OK > 14 jours"
```

Les canaux (e-mail, SMS, GCP Cloud Monitoring) restent une décision du propriétaire (`docs/MONITORING.md`).

**Verrouillage volontaire par un tiers.** Cinq échecs bloquent un compte 15 min, puis la durée double (24 h au plus, oubliée 24 h après la fin). Quelqu'un qui connaît l'e-mail d'un administrateur peut donc le bloquer. Levée par un opérateur habilité, après sauvegarde : `DELETE FROM "RateLimitBucket" WHERE scope = 'login-account';` (lève tous les verrous).

## 12. Rotation des secrets

| Secret | Effet de la rotation | Calendrier proposé |
|---|---|---|
| `AUTH_SECRET` | toutes les sessions et tous les challenges deviennent invalides ; les empreintes de limitation de débit repartent à zéro | 12 mois, et immédiatement après tout incident |
| Mot de passe PostgreSQL (`DATABASE_URL`) | redémarrage de l'application | 12 mois |
| `MFA_ENCRYPTION_KEY` | secrets TOTP illisibles : ré-enrôlement de tous les comptes (pas de double clé) | uniquement sur incident |

Procédure (`AUTH_SECRET`) :

```bash
openssl rand -base64 48                     # nouvelle valeur, hors Git
# éditer /home/clevones/apps/clevones.com/.env (AUTH_SECRET=…), puis :
sudo systemctl restart clevones-web         # ou : pm2 restart clevones-com --update-env
```

Le démarrage refuse désormais en production un `AUTH_SECRET` de moins de 32 caractères ou égal à une valeur d'exemple ou de CI (`instrumentation.ts`).

## 13. Déploiement de la branche T086

À faire après fusion de la PR, par le propriétaire :

1. Sauvegarde vérifiée (§ 10). **Avant** toute bascule, vérifier que `AUTH_SECRET` et `MFA_ENCRYPTION_KEY` de la VM ne sont ni courts ni d'exemple : sinon la nouvelle version refuse de démarrer.
2. `git fetch && git checkout <sha-fusionné>` puis `npm ci && npm run build`.
3. Migrations **additives** :

   ```bash
   npx prisma migrate status
   npx prisma migrate deploy
   ```

   `20261126110000_add_mfa_challenge_purpose` (colonne `MfaChallenge.purpose`, défaut `admin-login`) et `20261126120000_add_session_version_rate_limit_bucket` (colonne `User.sessionVersion`, table `RateLimitBucket`). Depuis T093, aussi `20261201090000_add_contact_submission` (table `ContactSubmission`) : sans elle, le formulaire de contact répond 500.
4. `.env` : ajouter `TRUSTED_PROXY_HOPS=1` (après le § 6.1).
   **Ne jamais définir `CSP_REPORT_ONLY` en production** : la CSP ne bloquerait plus rien. Contrôle (aucune sortie attendue) :

   ```bash
   grep -nE '^(export )?CSP_REPORT_ONLY=' /home/clevones/apps/clevones.com/.env
   curl -sI https://clevones.com/ | grep -i 'content-security-policy-report-only'
   ```

5. Redémarrer l'application. **Conséquences attendues :**
   - toutes les sessions existantes sont invalides (nouveaux jetons avec version de session, preuve MFA et cookies `__Host-`) : chacun se reconnecte ;
   - un ADMIN ou SUPER_ADMIN sans MFA est redirigé vers l'enrôlement forcé dès sa connexion (procédure et secours : `docs/ADMIN_MFA.md`).
6. Contrôles :

   ```bash
   curl -sI https://clevones.com/ | sort
   curl -sI https://clevones.com/admin/login | grep -Ei 'cache-control|content-security-policy|strict-transport'
   curl -s -o /dev/null -w '%{http_code}\n' https://clevones.com/health
   ```

## 14. Option bouclier réseau : Cloudflare (décision S2)

**Avantages (offre gratuite)** : absorption DDoS (couches 3/4 et 7), WAF de base et règles de limitation simples, masquage de l'IP de la VM, certificats en bordure, cache des fichiers statiques.

**Limites** : Cloudflare déchiffre le trafic (tiers de confiance pour les mots de passe et documents) ; règles WAF avancées payantes ; débogage plus complexe ; l'IP de la VM doit rester secrète (ancien DNS, en-têtes, e-mails) sinon le bouclier est contourné.

**Étapes :**

1. Créer la zone `clevones.com` chez Cloudflare, importer les enregistrements, passer les serveurs de noms chez le registraire.
2. SSL/TLS en mode **Full (strict)**, avec le certificat Let's Encrypt existant (ou un certificat d'origine Cloudflare).
3. Nginx : ne faire confiance à `CF-Connecting-IP` que pour les plages Cloudflare officielles :

   ```nginx
   # /etc/nginx/conf.d/cloudflare-realip.conf — liste à jour : https://www.cloudflare.com/ips/
   set_real_ip_from 173.245.48.0/20;
   # … une ligne par plage IPv4 et IPv6 publiée …
   real_ip_header CF-Connecting-IP;
   ```

   `$remote_addr` devient l'IP du visiteur ; le § 6.1 reste inchangé (`X-Forwarded-For $remote_addr`, `TRUSTED_PROXY_HOPS=1`).
4. Pare-feu : n'autoriser 80/443 **que** depuis les plages Cloudflare (règle GCP + `ufw`), pour que la VM ne soit plus joignable en direct.
5. Désactiver la mise en cache Cloudflare pour `/admin*`, `/portal*`, `/api/*`, `/sign-in*` (règle de cache « Bypass »).
6. Changer l'IP publique de la VM après la bascule si l'ancienne a été largement exposée.

## 15. Mise en service de l'e-mail

Les demandes de contact sont enregistrées en base (`/admin/contacts`) **avant** tout e-mail. Sans fournisseur, rien n'est perdu, mais personne n'est notifié : consulter `/admin/contacts` chaque jour. Le démarrage affiche alors un avertissement `[startup] E-mail notifications are NOT delivered`.

1. **Compte** : créer un compte Resend (`resend`) ou Brevo (`brevo`), activer sa double authentification.
2. **Domaine** : ajouter `clevones.com` (ou `mail.clevones.com`) chez le fournisseur, puis poser chez le gestionnaire DNS les enregistrements qu'il affiche :
   - **SPF** : un seul enregistrement `v=spf1` par nom. S'il en existe déjà un, y ajouter l'`include` du fournisseur, ne pas en créer un second ;
   - **DKIM** : copier exactement la clé affichée ;
   - **DMARC** : s'il n'existe pas, commencer par `v=DMARC1; p=none; rua=mailto:<boîte de suivi>`, puis passer à `quarantine` et `reject` après quelques semaines sans anomalie.

   ```bash
   dig +short TXT clevones.com | grep spf1
   dig +short TXT _dmarc.clevones.com
   ```

3. **Clé** : créer une clé limitée à l'envoi. Ne la coller dans aucun ticket ni terminal partagé.
4. **Variables** dans `/home/clevones/apps/clevones.com/.env` (mode `600`) :

   | Variable | Contenu |
   |---|---|
   | `EMAIL_PROVIDER` | `resend` ou `brevo` |
   | `EMAIL_API_KEY` | la clé (secret) |
   | `EMAIL_FROM` | adresse du domaine vérifié, ou `Nom <adresse>` |
   | `CONTACT_NOTIFICATION_TO` | boîte qui reçoit les notifications |

   Puis `sudo systemctl restart clevones-web` (ou `pm2 restart clevones-com --update-env`).
5. **Test** : envoyer une demande depuis `https://clevones.com/contact`, vérifier qu'elle est dans `/admin/contacts` **et** dans la boîte, que « Répondre » vise le visiteur, et que l'en-tête `Authentication-Results` indique `spf=pass`, `dkim=pass`, `dmarc=pass`. Clôturer puis supprimer la demande de test.
6. **En cas d'échec** : chercher `[contact] notification not sent` dans les journaux (`http_401` : clé ; `http_403`/`http_422` : domaine ou expéditeur ; `timeout`/`network` : réseau). La demande reste en base. Aucune donnée personnelle n'y est écrite.

Délai : 5 s par tentative, trois tentatives au plus, pas de nouvelle tentative si le fournisseur refuse la demande.

**Rétention** : `npm run data:purge-submissions -- --dry-run` (24 mois par défaut), puis `--apply` après sauvegarde. Jamais automatique ; toutes les demandes plus anciennes sont supprimées, quel que soit leur statut.

**Confidentialité** : ces données et le fournisseur choisi doivent figurer dans la politique de confidentialité. À faire valider par un juriste.
