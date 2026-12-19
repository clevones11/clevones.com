# Ouvrir l'espace équipe en production : `workspace.clevones.com`

Tâche X200 : T104. Ce guide détaille, pour le serveur AWS, la section « Espace équipe » de [`DEPLOYMENT.md`](../../DEPLOYMENT.md). L'espace lui-même (T097) est décrit dans [`docs/workspace/RAPPORTS.md`](../workspace/RAPPORTS.md).

Rien dans ce guide n'a été exécuté par son auteur : c'est vous qui lancez chaque commande. Aucune commande n'affiche le contenu de `.env`.

**État de départ supposé** :
- serveur AWS `clevones-prod`, Elastic IP `13.38.232.233` ;
- application en version `afa5fe3`, service `clevones-web` ;
- Nginx et Certbot en place pour `clevones.com` et `www.clevones.com` ;
- un compte `SUPER_ADMIN` avec MFA, créé par `35-first-admin.sh`.

## Où lancer les commandes

| Repère | Où | Comment l'ouvrir |
|---|---|---|
| **FEDORA** | terminal de votre poste Fedora | application Terminal |
| **CLOUDSHELL** | terminal AWS dans le navigateur | console AWS → icône `>_` en haut |
| **SERVEUR** | terminal du serveur, par Session Manager | console AWS → EC2 → Instances → `clevones-prod` → **Connect** → **Session Manager** → **Connect**, puis `sudo -iu ubuntu` |
| **NAVIGATEUR** | Squarespace, la console `/admin`, l'espace équipe | votre navigateur |

Les commandes SERVEUR supposent la copie d'installation `~/clevones-install` du guide AWS, en version `afa5fe3`.

## Ce qu'il faut savoir avant de commencer

- **Aucun nouveau déploiement n'est nécessaire pour l'espace équipe.**
  - Son code n'a pas changé depuis `afa5fe3` : `git diff afa5fe3 main` est vide pour `lib/workspace`, `app/workspace`, `middleware.ts`, `prisma/`, `ops/nginx/` et la console `/admin/users`.
  - Sa migration (`20261212120000_add_workspace_reports`) fait partie de `afa5fe3`, et `30-app.sh` l'a appliquée. L'étape 0 le vérifie.
- **Une seule variable à ajouter** : `WORKSPACE_HOST`. `APP_ORIGIN` reste `https://clevones.com`. Les secrets existants (`AUTH_SECRET`, clé MFA) servent aussi à l'espace équipe : rien à générer.
- **`50-nginx.sh` ne gère pas l'espace équipe.** Il n'installe que `clevones.com.conf` ; `ops/nginx/workspace.clevones.com.conf` existe dans le dépôt mais s'installe à la main (étape 2). Ce guide ne relance pas `50-nginx.sh`.
  - Celui de `afa5fe3` n'écrase pas une configuration passée par Certbot, mais ses contrôles échouent après Certbot (corrigé par T100, sur `main`, non déployé).
  - Pour le relancer un jour, mettez d'abord à jour la copie d'installation, pas l'application : `cd ~/clevones-install && git fetch && git checkout --detach <SHA de main>`.
- **HSTS `includeSubDomains`** est actif sur `clevones.com` : un navigateur qui connaît déjà le site exigera HTTPS sur `workspace.clevones.com`. Enchaînez donc les étapes 1 à 3 sans pause : DNS, Nginx, puis certificat.
- **Ordre conseillé** : 0 → 1 → 2 → 3 → 4 → 5 → 6. L'espace n'est visible du public qu'à l'étape 4.

---

## Étape 0 — Vérifications (lecture seule)

**SERVEUR** : version de l'application en service.

```bash
sudo -u clevones git -C /home/clevones/apps/clevones.com rev-parse --short HEAD
```

Attendu : `afa5fe3`.

**SERVEUR** : migration de l'espace équipe appliquée.

```bash
sudo -u postgres psql -X -Atq -d clevones_prod -c "SELECT migration_name, finished_at IS NOT NULL FROM _prisma_migrations WHERE migration_name = '20261212120000_add_workspace_reports';"
```

Attendu : `20261212120000_add_workspace_reports|t`. Une ligne vide signale une migration non appliquée : arrêtez-vous et relancez d'abord `30-app.sh --sha <SHA complet de afa5fe3>`, après une sauvegarde (guide AWS, étape 10).

**SERVEUR** : au moins un `SUPER_ADMIN` actif avec MFA (il créera le Responsable à l'étape 5).

```bash
sudo -u postgres psql -X -Atq -d clevones_prod -c "SELECT count(*) FROM \"User\" WHERE role = 'SUPER_ADMIN' AND status = 'ACTIVE' AND \"mfaEnabled\";"
```

Attendu : `1` ou plus.

**SERVEUR** : la dernière sauvegarde s'est bien passée.

```bash
systemctl list-timers clevones-backup.timer --no-pager
```

```bash
sudo journalctl -u clevones-backup.service -n 20 --no-pager
```

Si la dernière exécution date de plus d'un jour ou a échoué, lancez-en une avant de continuer : `sudo systemctl start clevones-backup.service`.

**FEDORA** : enregistrements existants du domaine, pour ne rien oublier à l'étape 1.

```bash
dig +short AAAA clevones.com
```

```bash
dig +short CAA clevones.com
```

- `AAAA` vide : pas d'IPv6, ne créez pas d'`AAAA` pour `workspace`.
- `CAA` vide : rien à faire. Sinon, une ligne `issue "letsencrypt.org"` doit y figurer, sans quoi Certbot échouera à l'étape 3.

`dig` manquant : `sudo dnf install bind-utils`.

**CLOUDSHELL** (facultatif) : l'Elastic IP est bien attachée au serveur.

```bash
aws ec2 describe-addresses --public-ips 13.38.232.233 --query 'Addresses[0].InstanceId' --output text
```

Attendu : l'identifiant `i-…` de `clevones-prod` (voir [`FICHE-SERVEUR.md`](FICHE-SERVEUR.md)).

---

## Étape 1 — DNS chez Squarespace

Le nom `workspace.clevones.com` doit aboutir à `13.38.232.233`. Les deux formes conviennent, avec la même vérification :

| Forme | Type | Host | Data | Remarque |
|---|---|---|---|---|
| alias (**déjà en place**) | `CNAME` | `workspace` | `clevones.com` | suit automatiquement l'adresse de `clevones.com` |
| adresse directe | `A` | `workspace` | `13.38.232.233` | à changer à la main si l'IP change |

**FEDORA** : voir ce qui existe déjà.

```bash
dig +short CNAME workspace.clevones.com @8.8.8.8
```

```bash
dig +short A workspace.clevones.com @8.8.8.8
```

- **`clevones.com.` à la première commande** : le CNAME existe, **ne créez rien** dans Squarespace. N'ajoutez surtout pas d'`A` à côté : un nom qui porte un CNAME ne peut avoir aucun autre enregistrement.
- **Rien à la première commande, et rien à la seconde** : créez l'une des deux formes dans **NAVIGATEUR** <https://account.squarespace.com/domains> → `clevones.com` → **DNS** → **DNS Settings** → **Add record**. Le champ Host reçoit `workspace` seul, sans `.clevones.com`.
- Pas d'`AAAA` pour `workspace`, sauf si `clevones.com` en a un (étape 0) ; avec un CNAME, l'`AAAA` de `clevones.com` est suivi automatiquement.
- **Ne touchez à rien d'autre** : ni aux MX, ni aux TXT de la messagerie, ni aux enregistrements de `clevones.com` et `www`.

**Vérification commune** : la dernière ligne de la seconde commande doit être `13.38.232.233`.
- Avec le CNAME, `dig` affiche d'abord `clevones.com.`, puis l'adresse.
- Avec un `A`, il affiche l'adresse seule.
- Un nouvel enregistrement met en général quelques minutes, jusqu'à quelques heures, à répondre. Ne passez à l'étape 2 qu'après ce résultat.

Le CNAME ne change rien pour la suite. Certbot vérifie le nom par HTTP sur l'adresse finale (`13.38.232.233`), et la règle CAA lue est celle de `clevones.com` (étape 0).

---

## Étape 2 — Nginx : le site `workspace.clevones.com`

La configuration existe déjà dans le dépôt : `ops/nginx/workspace.clevones.com.conf`. Elle est en HTTP seul, avec les mêmes limites de débit que le site (connexion : 10 requêtes par minute) et le même proxy vers `127.0.0.1:3000`. Elle crée un **nouveau fichier** : la configuration HTTPS posée par Certbot pour `clevones.com` n'est pas modifiée.

**SERVEUR** : sauvegarde de la configuration actuelle, Nginx et certificats. L'archive contient des clés privées : elle reste dans `/root`, lisible par root seul.

```bash
sudo bash -c 'umask 077; tar -C /etc -czf /root/avant-workspace-$(date -u +%Y%m%dT%H%M%SZ).tgz nginx letsencrypt' && sudo ls -l /root/ | grep avant-workspace
```

**SERVEUR** : vérifier que le fichier n'existe pas encore (sinon, arrêtez-vous et comparez).

```bash
ls -l /etc/nginx/sites-available/ /etc/nginx/sites-enabled/
```

Attendu : `clevones.com.conf` (et `default`), pas de `workspace.clevones.com.conf`.

**SERVEUR** : installer, activer, tester, recharger.

```bash
cd ~/clevones-install && git rev-parse --short HEAD
```

```bash
sudo install -m 644 ops/nginx/workspace.clevones.com.conf /etc/nginx/sites-available/workspace.clevones.com.conf
```

```bash
sudo ln -s /etc/nginx/sites-available/workspace.clevones.com.conf /etc/nginx/sites-enabled/workspace.clevones.com.conf
```

```bash
sudo nginx -t && sudo systemctl reload nginx
```

`nginx -t` doit répondre `syntax is ok` et `test is successful`. S'il refuse, rien n'est rechargé : retirez le lien (`sudo rm /etc/nginx/sites-enabled/workspace.clevones.com.conf`) et signalez le message.

**SERVEUR** : contrôle local, sans passer par le DNS.

```bash
curl -s -o /dev/null -w '%{http_code}\n' --resolve workspace.clevones.com:80:127.0.0.1 http://workspace.clevones.com/health
```

Attendu : `200`. L'application répond déjà sur ce nom : sans `WORKSPACE_HOST`, elle le traite comme le site public. C'est sans effet, puisque l'étape 3 ajoute HTTPS et la redirection, puis l'étape 4 active l'espace.

---

## Étape 3 — Certificat : ajouter `workspace.clevones.com` au certificat existant

**SERVEUR** : nom et domaines du certificat actuel.

```bash
sudo certbot certificates
```

Notez `Certificate Name` (normalement `clevones.com`) et la liste `Domains` (normalement `clevones.com www.clevones.com`). La commande suivante doit **reprendre tous ces domaines** et ajouter le nouveau : un domaine oublié serait retiré du certificat.

**SERVEUR** : essai à blanc (serveur de test Let's Encrypt, rien n'est installé ni modifié).

```bash
sudo certbot certonly --nginx --dry-run --cert-name clevones.com -d clevones.com -d www.clevones.com -d workspace.clevones.com
```

Attendu : `The dry run was successful.` En cas de `Timeout during connect`, vérifiez le DNS (étape 1) et le Security Group `clevones-web` (port 80 ouvert).

**SERVEUR** : ajout réel au certificat.

```bash
sudo certbot --nginx --cert-name clevones.com -d clevones.com -d www.clevones.com -d workspace.clevones.com --redirect
```

- Certbot demande de confirmer le changement de domaines du certificat : acceptez (`U` ou `Y` selon la version).
- Il ajoute le bloc HTTPS et la redirection HTTP → HTTPS au fichier `workspace.clevones.com.conf`.
- Pour `clevones.com` et `www`, il reconnaît les blocs HTTPS déjà en place et y installe le certificat élargi.

Remplacez `--cert-name clevones.com` si `certbot certificates` a affiché un autre nom.

**SERVEUR** : contrôles.

```bash
sudo nginx -t && sudo certbot certificates
```

Attendu : le même certificat, avec les trois domaines.

```bash
sudo certbot renew --dry-run
```

Attendu : `Congratulations, all simulated renewals succeeded`.

```bash
curl -s -o /dev/null -w '%{http_code} %{redirect_url}\n' --resolve workspace.clevones.com:80:127.0.0.1 http://workspace.clevones.com/health
```

Attendu : `301 https://workspace.clevones.com/health`.

```bash
curl -s -o /dev/null -w '%{http_code}\n' --resolve clevones.com:443:127.0.0.1 https://clevones.com/health
```

Attendu : `200` (le site principal n'a pas bougé).

---

## Étape 4 — Variable `WORKSPACE_HOST` dans `.env`

`WORKSPACE_HOST` reçoit le nom d'hôte **seul** : pas de `https://`, pas de `/`.
- Une valeur mal formée, ou égale à l'hôte de `APP_ORIGIN`, empêche l'application de démarrer : l'erreur se voit tout de suite, pas chez un visiteur.
- Aucune autre variable n'est à ajouter.

**SERVEUR** : écrire la variable avec la fonction des scripts d'installation, sans ouvrir ni afficher `.env`.
- La valeur passe par une variable d'environnement ; elle n'est pas un secret.
- Le fichier est réécrit d'un coup et reste en `600`, propriétaire `clevones`.

```bash
cd ~/clevones-install && sudo bash -c 'set -euo pipefail; source ops/bootstrap/lib/commun.sh; CLEVONES_VALEUR=workspace.clevones.com env_ecrire "$APP_ENV" WORKSPACE_HOST'
```

**SERVEUR** : contrôle. Seule la ligne de `WORKSPACE_HOST` s'affiche, jamais le reste du fichier.

```bash
sudo grep -c '^WORKSPACE_HOST=' /home/clevones/apps/clevones.com/.env
```

```bash
sudo grep '^WORKSPACE_HOST=' /home/clevones/apps/clevones.com/.env
```

```bash
sudo stat -c '%a %U' /home/clevones/apps/clevones.com/.env
```

Attendu, dans l'ordre :
- `1` ;
- `WORKSPACE_HOST="workspace.clevones.com"` ;
- `600 clevones`.

**SERVEUR** : redémarrer et vérifier le démarrage.

```bash
sudo systemctl restart clevones-web && sleep 5 && systemctl is-active clevones-web
```

```bash
sudo journalctl -u clevones-web -n 40 --no-pager | grep -iE 'error|exception|WORKSPACE_HOST' || echo "aucune erreur"
```

Attendu : `active`, puis `aucune erreur`. En cas d'erreur `WORKSPACE_HOST must…`, corrigez la valeur, ou fermez l'espace (voir « Fermer l'espace » plus bas) et redémarrez.

À partir d'ici :
- l'espace est servi sur `https://workspace.clevones.com` ;
- `https://clevones.com/workspace` y redirige ;
- le pied de page du site affiche l'entrée « Espace équipe ».

---

## Étape 5 — Premier compte Responsable (`STAFF_MANAGER`)

**Aucun script n'est nécessaire, et je n'en propose pas.** La console `/admin/users` sait déjà créer un compte `STAFF_MANAGER` :
- seul un `SUPER_ADMIN` peut le faire ;
- elle exige un code MFA de moins de 10 minutes ;
- elle journalise la création (`USER_CREATED`, avec le rôle et l'auteur).

Un script comme `35-first-admin.sh` passerait à côté de ce journal : l'auteur de la création n'y figurerait pas. `35-first-admin.sh` reste réservé au premier `SUPER_ADMIN`, quand aucune console n'est encore accessible.

**Préparer** :
- une **adresse e-mail distincte** pour le Responsable. Elle ne peut pas être celle du `SUPER_ADMIN` : un compte d'équipe est un compte à part, sans accès à la console, et un `SUPER_ADMIN` sans rôle d'équipe ne peut pas entrer dans l'espace ;
- un mot de passe de 12 caractères au moins, généré par un gestionnaire de mots de passe.

**NAVIGATEUR** :
1. <https://clevones.com/admin/login> : connectez-vous avec le compte `SUPER_ADMIN`, puis saisissez le code MFA.
2. Ouvrez **Utilisateurs** (`/admin/users`), formulaire de création :
   - e-mail, prénom, nom ;
   - mot de passe ;
   - rôle **`STAFF_MANAGER (direction)`**.
3. **Créer**. Si la console demande une confirmation MFA, saisissez un nouveau code, puis recommencez.
4. Remettez le mot de passe à la personne par un autre canal que l'e-mail : en main propre, ou par le partage du gestionnaire de mots de passe.

**SERVEUR** (facultatif) : la création est journalisée. La requête n'affiche ni e-mail ni métadonnée.

```bash
sudo -u postgres psql -X -q -d clevones_prod -c "SELECT action, \"createdAt\" FROM \"AuditLog\" WHERE action IN ('USER_CREATED','STAFF_ROLE_CHANGED','MFA_ENABLED') ORDER BY \"createdAt\" DESC LIMIT 5;"
```

Pour la suite : un `STAFF_MANAGER` ne rédige pas de rapport. Les travailleurs reçoivent des comptes `STAFF_MEMBER`, créés de la même façon. Un `ADMIN` peut créer des `STAFF_MEMBER`, pas des `STAFF_MANAGER`.

---

## Étape 6 — Enrôlement MFA du Responsable, puis contrôles finaux

### 6.1 Enrôlement (la personne elle-même)

**NAVIGATEUR** (sur l'ordinateur), avec le téléphone à portée de main :
1. Installer Google Authenticator ou Microsoft Authenticator sur le téléphone.
2. Ouvrir <https://workspace.clevones.com>, qui redirige vers `/workspace/login`.
3. Saisir l'e-mail et le mot de passe, puis toucher **Configurer la MFA**.
4. Scanner le QR code, ou copier la clé, puis saisir le code à 6 chiffres.
5. **Noter les codes de récupération sur papier.** Ils ne s'affichent qu'une fois.
6. Se déconnecter, puis se reconnecter : le code MFA doit être demandé.

### 6.2 Contrôles publics

**FEDORA** :

```bash
dig +short A workspace.clevones.com
```

Attendu : `13.38.232.233` en dernière ligne, précédé de `clevones.com.` avec le CNAME.

```bash
curl -s -o /dev/null -w '%{http_code} %{redirect_url}\n' http://workspace.clevones.com/
```

Attendu : `301 https://workspace.clevones.com/`.

```bash
curl -s -o /dev/null -w '%{http_code} %{redirect_url}\n' https://workspace.clevones.com/
```

Attendu : `307 https://workspace.clevones.com/workspace`.

```bash
curl -s -o /dev/null -w '%{http_code}\n' https://workspace.clevones.com/workspace/login
```

Attendu : `200`.

```bash
curl -s -o /dev/null -w '%{http_code}\n' https://workspace.clevones.com/contact
```

Attendu : `404`, car seul l'espace équipe est servi sur ce nom.

```bash
curl -s -o /dev/null -w '%{http_code}\n' https://workspace.clevones.com/admin/login
```

Attendu : `404`, car la console reste sur `clevones.com`.

```bash
curl -s -o /dev/null -w '%{http_code} %{redirect_url}\n' https://clevones.com/workspace
```

Attendu : `307 https://workspace.clevones.com/workspace`.

```bash
curl -sI https://workspace.clevones.com/workspace/login | grep -iE '^(strict-transport-security|cache-control|content-security-policy|x-frame-options):' | cut -c1-90
```

Attendu : les quatre en-têtes, dont `cache-control: no-store`.

```bash
echo | openssl s_client -connect workspace.clevones.com:443 -servername workspace.clevones.com 2>/dev/null | openssl x509 -noout -ext subjectAltName -enddate
```

Attendu : `DNS:clevones.com, DNS:www.clevones.com, DNS:workspace.clevones.com` et une date d'expiration dans environ 90 jours.

**SERVEUR** : le site principal n'a pas changé.

```bash
cd ~/clevones-install && bash ops/bootstrap/60-verify.sh --ip 13.38.232.233
```

Attendu : le même résultat qu'avant l'ouverture.

**SERVEUR** : enrôlement MFA journalisé (`MFA_ENABLED`), avec la requête d'audit de l'étape 5.

### 6.3 Surveillance (facultatif)

**CLOUDSHELL** : pour être prévenu d'une panne, ajoutez un health check Route 53 sur `workspace.clevones.com`, port 443, chemin `/health`. La procédure est celle de l'étape 11.1 de [`NOUVEAU-SERVEUR-AWS.md`](NOUVEAU-SERVEUR-AWS.md), avec ce nom d'hôte ; cela fait un health check de plus à payer.

Notez dans [`FICHE-SERVEUR.md`](FICHE-SERVEUR.md) la date d'ouverture et le nom `workspace.clevones.com`.

---

## Fermer l'espace (retour arrière)

**SERVEUR** : vider la variable, puis redémarrer. `/workspace` répond alors 404 partout, et l'entrée du pied de page disparaît. Les données restent en base.

```bash
cd ~/clevones-install && sudo bash -c 'set -euo pipefail; source ops/bootstrap/lib/commun.sh; CLEVONES_VALEUR= env_ecrire "$APP_ENV" WORKSPACE_HOST'
```

```bash
sudo systemctl restart clevones-web && sleep 5 && systemctl is-active clevones-web
```

Le site Nginx et le certificat peuvent rester en place. Pour retirer aussi le site, enlevez seulement le lien : `sudo rm /etc/nginx/sites-enabled/workspace.clevones.com.conf && sudo nginx -t && sudo systemctl reload nginx`.

---

## Ce qui manque ou reste à décider

| Point | État | Conséquence |
|---|---|---|
| Nouveau déploiement | **inutile** pour l'espace équipe, dont le code est identique à `afa5fe3` | `main` contient d'autres corrections non déployées, sans lien avec l'espace : T101 (liens vers les sites hors ligne), et T099/T100 (scripts d'installation, qui ne servent qu'à les relancer) |
| Réinitialisation du mot de passe ou de la MFA | **absente** | une personne qui perd son téléphone **et** ses codes de récupération a besoin d'un nouveau compte, avec une autre adresse |
| Changement du mot de passe initial | **absent** : aucune obligation de le changer à la première connexion | le `SUPER_ADMIN` qui crée le compte connaît le mot de passe. Remettez-le par un canal sûr ; une tâche séparée pourrait imposer le changement |
| Textes juridiques (conditions d'utilisation de l'espace, politique de confidentialité, registre des traitements) | **non rédigés** ([blueprint](../architecture/WORKSPACE-BLUEPRINT.md), préalables) | décision du propriétaire avant d'y mettre les données de l'équipe ; conformité RDC à faire valider |
| Durée de conservation des rapports | **non décidée** | la purge compte sans supprimer et n'est jamais automatique ([`RAPPORTS.md`](../workspace/RAPPORTS.md)) |
| Pièces jointes aux rapports | non livrées | tâche séparée |
| Phrase publique « nous utilisons nos propres applications » | reste désactivée (`TEAM_USES_OWN_APPS`) | à activer seulement quand l'équipe utilise réellement l'espace |
| Console `/admin` | reste sur `clevones.com` (404 sur `workspace.clevones.com`) | conforme à la phase 1 |
| `50-nginx.sh` | n'installe pas le site de l'espace équipe | à relancer un jour : mettre d'abord à jour la copie d'installation (voir le début de ce guide) |
