# Installer le serveur de production de clevones.com sur AWS

Tâche X200 : T095. Variante **AWS** du guide [`NOUVEAU-SERVEUR.md`](NOUVEAU-SERVEUR.md) (Google Cloud, T094). Les deux variantes restent utilisables : les scripts `ops/bootstrap/*` fonctionnent pour Google Cloud par défaut, et pour AWS avec l'option `--cloud=aws`.

Pourquoi cette variante : le compte Google Cloud est bloqué (prépaiement non crédité). Le serveur démarre sur AWS ; un retour vers Google Cloud reste possible (étape 12).

Ce guide ne détaille que ce qui **diffère** sur AWS : compte (étape 0), serveur (étape 1), sauvegardes (étape 10), surveillance (étape 11), retour vers GCP (étape 12). Pour les étapes 2 à 9 (système, base, application, Nginx, DNS, HTTPS, recette), suivez le guide commun avec les ajustements indiqués ici.

Rien dans ce guide n'a été exécuté par l'auteur : c'est vous qui tapez chaque commande. Aucun secret n'est écrit dans ce dépôt ni affiché par les scripts. Notez les valeurs non secrètes (compte, région, instance, IP, bucket) dans [`FICHE-SERVEUR.md`](FICHE-SERVEUR.md), section AWS.

## Où taper les commandes

| Repère | Où | Comment l'ouvrir |
|---|---|---|
| 🌐 **Console** | Console AWS dans le navigateur | <https://console.aws.amazon.com> |
| ☁️ **CloudShell** | Terminal AWS dans le navigateur, déjà connecté à votre compte, avec l'AWS CLI | icône `>_` dans la barre du haut de la console |
| 🖥️ **Serveur** | Terminal du serveur, par Session Manager | Console → EC2 → Instances → cocher `clevones-prod` → **Connect** → onglet **Session Manager** → **Connect** |
| 💻 **Ordinateur** | Terminal de votre ordinateur | Terminal (macOS, Linux) ou PowerShell / Kleopatra (Windows) |
| 🔤 **Squarespace** | Gestion DNS du domaine | <https://account.squarespace.com/domains> |

Copiez les commandes exactement. Remplacez seulement les parties entre `<…>`.

## Vue d'ensemble

| Étape | Où | Script ou action | Contrôle attendu |
|---|---|---|---|
| 0 | 🌐 | compte en **Paid plan**, MFA root, administrateur, budget, contacts, région | budget et crédits visibles, MFA actif |
| 1 | ☁️ | rôle d'instance, Security Group 80/443, instance EC2, Elastic IP | session Session Manager ouverte, `Ubuntu 24.04` |
| 2 | 🖥️ | `sudo bash ops/bootstrap/10-system.sh --cloud=aws` | `SOCLE_SYSTEME_OK`, ufw sans 22 |
| 3 à 9 | 🖥️ 🔤 🌐 | comme le guide commun (scripts 20 à 60, DNS, HTTPS, recette) | mêmes contrôles |
| 10 | ☁️ 🖥️ 💻 | bucket S3, `sudo bash ops/bootstrap/70-backups.sh --cloud=aws …` | `SAUVEGARDES_OK` + déchiffrement réussi sur 💻 |
| 11 | 🌐 ☁️ | Route 53 health check, alerte disque | e-mail de test reçu |
| 12 | — | retour possible vers Google Cloud | non exécuté maintenant |

Le serveur n'est **en production** qu'après l'étape 10 (premier test de restauration réussi). Tous les scripts acceptent `--dry-run` et `--help`, et sont relançables.

---

## Étape 0 — Compte AWS (🌐 navigateur)

**Pourquoi c'est vital.** L'ancien serveur a disparu avec son projet Google Cloud. Sur AWS, le même risque existe : un compte fermé ou suspendu (plan gratuit arrivé à échéance, paiement refusé, e-mails d'alerte non lus) emporte le serveur et ses disques. Les réglages ci-dessous réduisent ce risque ; la copie hebdomadaire **hors d'AWS** (étape 10.4) le couvre.

### 0.1 Inscription : choisir le **Paid plan** dès le départ

<https://aws.amazon.com> → *Create an AWS Account*. Les comptes créés depuis le 15/07/2025 reçoivent jusqu'à **200 USD de crédits**, avec deux formules :

| | *Free plan* | *Paid plan* (à choisir) |
|---|---|---|
| Crédits | jusqu'à 200 USD | les mêmes crédits |
| Fin | **fermeture automatique du compte** après 6 mois ou à l'épuisement des crédits | aucune fermeture automatique |
| Usage prévu par AWS | évaluation | production |
| Après les crédits | compte fermé tant qu'il n'est pas passé en *Paid plan* | facturation normale de la consommation |

**Choisissez *Paid plan*.** Un serveur de production ne doit jamais dépendre d'une échéance automatique : c'est exactement le scénario qui a fait perdre l'ancien serveur. Les crédits s'appliquent de la même façon ; vous ne payez qu'au-delà, et le budget (0.5) vous prévient bien avant.

Pendant l'inscription :

- **Adresse e-mail du compte (root)** : une adresse que vous lirez encore dans des années, sur un domaine que vous contrôlez (par exemple une boîte `@clevones.com` sur Namecheap Private Email). Si cette boîte disparaît, la récupération du compte devient très difficile.
- **Moyen de paiement** : carte valide ; notez sa date d'expiration dans votre agenda.
- **Plan de support** : *Basic* (gratuit).

### 0.2 Sécuriser l'utilisateur root

L'utilisateur *root* (l'adresse e-mail du compte) a tous les droits, y compris fermer le compte. Il ne doit servir que pour les tâches qui l'exigent.

1. Connecté en root : menu du compte (en haut à droite) → *Security credentials*.
2. *Multi-factor authentication (MFA)* → *Assign MFA device* : une **clé d'accès (passkey) ou clé de sécurité**, ou une application d'authentification (Google Authenticator, Aegis…). Enregistrez un **second** appareil si possible (AWS en accepte plusieurs) : la perte d'un téléphone ne doit pas bloquer le compte.
3. *Access keys* : la liste doit être **vide**. Ne créez **jamais** de clé d'accès pour root ; supprimez-en une si elle existe.
4. Menu du compte → *Account* → *IAM user and role access to Billing information* → **Activate** (sans cela, l'administrateur de 0.3 ne voit ni budget ni crédits).
5. Rangez le mot de passe root dans le gestionnaire de mots de passe, déconnectez-vous. Ensuite, travaillez **toujours** avec l'administrateur de 0.3.

**Contrôle** : *Security credentials* montre au moins un appareil MFA et aucune clé d'accès. *IAM* → *Dashboard* → *Security recommendations* : « Root user has MFA » coché.

### 0.3 Un administrateur distinct de root

**Choix recommandé pour CLEVONE SARL aujourd'hui : un utilisateur IAM avec MFA, sans clé d'accès.**

| | Utilisateur IAM + MFA (recommandé ici) | IAM Identity Center |
|---|---|---|
| Mise en place | 5 minutes, dans *IAM* | crée une *AWS Organization*, un portail d'accès, des jeux de permissions |
| Connexion | URL de connexion du compte + mot de passe + MFA | portail Identity Center + mot de passe + MFA |
| Identifiants permanents | mot de passe console (protégé par MFA) ; **aucune clé d'accès** | aucun |
| Intérêt principal | simple pour une personne et un compte | plusieurs personnes ou plusieurs comptes |

Avec une seule personne qui administre un seul compte, et à condition de ne **jamais** créer de clé d'accès (les commandes passent par CloudShell, qui utilise votre session console), l'utilisateur IAM avec MFA offre une sécurité équivalente pour beaucoup moins d'étapes. Passez à IAM Identity Center le jour où une seconde personne doit administrer AWS.

1. *IAM* → *Account settings* → *Account alias* → `clevones` (ou un alias libre affiché par AWS). L'URL de connexion devient `https://<ALIAS>.signin.aws.amazon.com/console` : notez-la dans la fiche.
2. *IAM* → *Users* → *Create user* :
   - nom `clevones-admin` ;
   - cocher *Provide user access to the AWS Management Console* → *I want to create an IAM user* → mot de passe personnalisé long (gestionnaire de mots de passe), **décocher** « l'utilisateur doit changer son mot de passe » ;
   - *Attach policies directly* → `AdministratorAccess`.
3. Connectez-vous avec l'URL de 0.3.1 et `clevones-admin`, puis menu du compte → *Security credentials* → *Assign MFA device*.
4. Ne créez **aucune** clé d'accès (*Access keys*) pour cet utilisateur.

**Contrôle** : connecté en `clevones-admin`, *IAM* → *Users* → `clevones-admin` montre « MFA : Assigned » et « Access key : none ».

### 0.4 Contacts du compte

Menu du compte → *Account* → *Alternate contacts* : renseignez **Billing**, **Operations** et **Security** avec une adresse **surveillée** (la même que celle des budgets). C'est par ces contacts qu'AWS prévient en cas de problème de paiement, d'incident ou d'abus.

### 0.5 Budget, alertes et crédits

1. *Billing and Cost Management* → *Credits* : vérifiez le montant des crédits, leur date d'expiration et les services couverts. Notez-les dans la fiche. Revenez-y chaque mois.
2. *Billing and Cost Management* → *Budgets* → *Create budget* → *Customize (advanced)* → *Cost budget* :
   - nom `clevones-mensuel`, période **mensuelle** ;
   - montant : **à choisir par vous** (par exemple le coût mensuel estimé de l'étape 1, plus une marge) ;
   - **filtre / options avancées** : excluez le type de frais *Credit* (*Charge type* → *Credit* exclu). Sinon le budget affiche 0 tant que les crédits paient, et ne vous prévient de rien avant leur épuisement ;
   - alertes sur le coût **réel** à **50 %**, **90 %** et **100 %**, plus une alerte sur le coût **prévu** (*forecasted*) à 100 % ;
   - destinataire : l'adresse surveillée de 0.4.
3. Un budget **prévient**, il n'arrête rien.

**Contrôle** : le budget apparaît dans *Budgets* avec ses quatre alertes ; la page *Credits* affiche le solde.

### 0.6 Choisir la région

Les visiteurs sont surtout en RDC. Trois candidates :

| | `eu-west-3` (Paris) | `eu-west-1` (Irlande) | `af-south-1` (Le Cap) |
|---|---|---|---|
| Activation | active par défaut | active par défaut | **à activer à la main** : *Account* → *AWS Regions* → `Africa (Cape Town)` → *Enable* (de quelques minutes à quelques heures) |
| Services utilisés ici (EC2 `t3`, S3, Session Manager, CloudWatch, CloudShell) | disponibles | disponibles (région la plus complète d'Europe) | EC2, S3, Session Manager et CloudWatch disponibles ; si CloudShell manque, ouvrez-le dans une autre région et gardez `AWS_REGION=af-south-1` dans les commandes |
| Prix | à vérifier dans le [calculateur](https://calculator.aws) | en général parmi les moins chers d'Europe, à vérifier | en général plus cher, à vérifier |
| Chemin réseau réel depuis la RDC | inconnu | inconnu | inconnu : la proximité géographique ne garantit pas le chemin le plus court |

**Aucun chiffre de latence n'est affirmé ici : mesurez.** Depuis Kinshasa (et Kisangani si possible), sur les connexions des visiteurs (fibre de bureau et données mobiles), à trois moments de la journée :

```bash
# 💻 Ordinateur (macOS, Linux, ou Git Bash sous Windows) — temps d'établissement de la connexion TLS, en secondes.
for r in eu-west-3 eu-west-1 af-south-1; do
  for i in 1 2 3 4 5; do
    curl -s -o /dev/null -w "$r %{time_appconnect}\n" "https://ec2.$r.amazonaws.com/"
  done
done
```

Notez la médiane de chaque région dans la fiche. Complément visuel possible : <https://www.cloudping.info> (outil public non officiel, depuis le navigateur).

**Recommandation par défaut** : `eu-west-3` (Paris) ou `eu-west-1` (Irlande), la plus rapide d'après vos mesures ; à écart faible (moins de 20 ms), la moins chère dans le calculateur. Choisissez `af-south-1` seulement si elle est **nettement** plus rapide : activation manuelle, prix plus élevé, et crédits consommés plus vite.

Dans la suite : `<REGION>` = la région choisie.

---

## Étape 1 — Créer le serveur EC2 (☁️ CloudShell)

### Choix faits

**Système.** Ubuntu Server 24.04 LTS, image (AMI) **officielle de Canonical** (propriétaire AWS `099720109477`). Elle contient déjà l'agent Session Manager.

**Type d'instance.** Recommandé : **`t3.medium`** (2 vCPU, 4 Gio). `npm run build` (Next.js) peut s'arrêter avec `Killed` en dessous de 4 Gio, alors que PostgreSQL et Nginx tournent à côté. Architecture x86_64, la même que la CI et que la variante Google Cloud.
Alternatives : `t3.small` (2 Gio) avec un fichier d'échange (`--swap 2G` à l'étape 2), moins cher mais construction plus lente et moins de marge ; `t4g.medium` (processeur ARM, souvent moins cher) n'est pas retenu, car rien n'est testé sur ARM dans ce projet. Une instance se redimensionne plus tard (arrêt, *Change instance type*, démarrage ; l'Elastic IP reste).
Les `t3` fonctionnent en mode *Unlimited* par défaut : une charge processeur soutenue (longue construction) peut coûter un peu plus ; le budget de 0.5 le montre.

**Disque.** 30 Gio `gp3`, **chiffré**, conservé si l'instance est supprimée (`DeleteOnTermination=false` : une suppression par erreur ne détruit pas les données ; pensez à supprimer ce volume vous-même si vous abandonnez le serveur).

**Accès (recommandé) : Session Manager, aucun port 22.** L'agent installé sur le serveur ouvre lui-même une connexion sortante HTTPS vers AWS ; vous ouvrez un terminal depuis la console, après connexion avec MFA. Aucun port d'administration n'est ouvert sur Internet, aucune clé SSH à protéger. Il faut seulement le rôle `AmazonSSMManagedInstanceCore` sur l'instance.

**Accès (alternative) : clé SSH + port 22 limité à votre IP.** Voir 1.6. Limites : l'IP d'une box ou d'un téléphone change, et l'accès est perdu jusqu'à la mise à jour de la règle ; l'IP partagée d'un opérateur mobile ouvre le port à d'autres abonnés ; la clé privée est à protéger par vous.

**IMDSv2 obligatoire.** Le service de métadonnées de l'instance (qui fournit les identifiants temporaires du rôle) n'accepte que des requêtes avec jeton de session : cela bloque une famille d'attaques où une requête forgée vers le serveur ferait fuir ces identifiants.

**Elastic IP.** Sans elle, l'adresse publique change à chaque arrêt/démarrage et le DNS ne pointe plus vers le serveur. Toute adresse IPv4 publique est facturée par AWS (attachée ou non) : libérez-la si vous abandonnez le serveur.

**Protection contre la suppression** (*termination protection*) : une suppression accidentelle de l'instance est refusée tant que la protection n'est pas retirée.

**Coût.** Ordre de grandeur pour `t3.medium` + 30 Gio `gp3` + une IPv4 publique : quelques dizaines de dollars par mois, selon la région. Faites l'estimation dans le [calculateur](https://calculator.aws) et notez-la dans la fiche : 200 USD de crédits couvrent donc quelques mois, pas une année.

### 1.1 Préparer CloudShell

Connecté en `clevones-admin`, choisissez `<REGION>` dans le sélecteur de région (en haut à droite), puis ouvrez ☁️ CloudShell :

```bash
export AWS_REGION=<REGION> AWS_DEFAULT_REGION=<REGION>
git clone https://github.com/clevones11/clevones.com.git ~/clevones-install
cd ~/clevones-install
aws sts get-caller-identity --query Arn --output text
```

Attendu : `arn:aws:iam::<COMPTE>:user/clevones-admin`. Notez `<COMPTE>` (12 chiffres) dans la fiche. Si CloudShell se ferme, rouvrez-le et retapez la première ligne : le dossier `~/clevones-install` est conservé.

### 1.2 Chiffrement des disques par défaut et rôle de l'instance

```bash
# Tous les nouveaux disques EBS de la région seront chiffrés.
aws ec2 enable-ebs-encryption-by-default

# Rôle porté par l'instance : Session Manager seulement pour l'instant (sauvegardes à l'étape 10).
aws iam create-role --role-name clevones-prod-ec2 \
  --assume-role-policy-document file://ops/aws/role-confiance-ec2.json
aws iam attach-role-policy --role-name clevones-prod-ec2 \
  --policy-arn arn:aws:iam::aws:policy/AmazonSSMManagedInstanceCore
aws iam create-instance-profile --instance-profile-name clevones-prod-ec2
aws iam add-role-to-instance-profile --instance-profile-name clevones-prod-ec2 --role-name clevones-prod-ec2
```

Le fichier [`ops/aws/role-confiance-ec2.json`](../../ops/aws/role-confiance-ec2.json) n'autorise que le service EC2 à porter ce rôle.

### 1.3 Security Group : 80 et 443 publics, rien d'autre

```bash
VPC_ID=$(aws ec2 describe-vpcs --filters Name=is-default,Values=true --query 'Vpcs[0].VpcId' --output text)
SG_ID=$(aws ec2 create-security-group --group-name clevones-web \
  --description "clevones.com : HTTP et HTTPS publics" --vpc-id "$VPC_ID" --query GroupId --output text)
aws ec2 authorize-security-group-ingress --group-id "$SG_ID" --ip-permissions \
  'IpProtocol=tcp,FromPort=80,ToPort=80,IpRanges=[{CidrIp=0.0.0.0/0}]' \
  'IpProtocol=tcp,FromPort=443,ToPort=443,IpRanges=[{CidrIp=0.0.0.0/0}]'
echo "$SG_ID"
```

Notez `<SG_ID>` (`sg-…`) dans la fiche. Si `VPC_ID` vaut `None`, la région n'a pas de VPC par défaut : *VPC* → *Your VPCs* → *Actions* → *Create default VPC*, puis relancez.

### 1.4 L'instance

```bash
AMI_ID=$(aws ssm get-parameter \
  --name /aws/service/canonical/ubuntu/server/24.04/stable/current/amd64/hvm/ebs-gp3/ami-id \
  --query Parameter.Value --output text)
aws ec2 describe-images --image-ids "$AMI_ID" --query 'Images[0].[OwnerId,Name]' --output text
```

Attendu : `099720109477` suivi d'un nom `ubuntu/images/hvm-ssd-gp3/ubuntu-noble-24.04-amd64-server-…`. **Si le premier nombre est différent, arrêtez** : ce n'est pas une image Canonical.

```bash
INSTANCE_ID=$(aws ec2 run-instances \
  --image-id "$AMI_ID" --instance-type t3.medium \
  --security-group-ids "$SG_ID" \
  --iam-instance-profile Name=clevones-prod-ec2 \
  --metadata-options HttpTokens=required,HttpEndpoint=enabled,HttpPutResponseHopLimit=1 \
  --block-device-mappings 'DeviceName=/dev/sda1,Ebs={VolumeSize=30,VolumeType=gp3,Encrypted=true,DeleteOnTermination=false}' \
  --disable-api-termination \
  --tag-specifications 'ResourceType=instance,Tags=[{Key=Name,Value=clevones-prod}]' \
                       'ResourceType=volume,Tags=[{Key=Name,Value=clevones-prod-disque}]' \
  --query 'Instances[0].InstanceId' --output text)
echo "$INSTANCE_ID"
```

Notez `<INSTANCE_ID>` (`i-…`) dans la fiche. Aucune clé SSH n'est associée (accès Session Manager). Si AWS répond `Invalid IAM Instance Profile name`, le profil de 1.2 n'est pas encore propagé : attendez 30 secondes et relancez cette commande.

### 1.5 Elastic IP

```bash
ALLOC_ID=$(aws ec2 allocate-address --domain vpc \
  --tag-specifications 'ResourceType=elastic-ip,Tags=[{Key=Name,Value=clevones-ip}]' \
  --query AllocationId --output text)
aws ec2 wait instance-running --instance-ids "$INSTANCE_ID"
aws ec2 associate-address --instance-id "$INSTANCE_ID" --allocation-id "$ALLOC_ID"
aws ec2 describe-addresses --allocation-ids "$ALLOC_ID" --query 'Addresses[0].PublicIp' --output text
```

L'adresse affichée est `<ELASTIC_IP>` : notez-la dans la fiche. Dans le guide commun, `<IP_STATIQUE>` désigne cette adresse.

### 1.6 Alternative : clé SSH + port 22 limité à votre IP

À faire **à la place** de « aucune clé » en 1.4, seulement si vous ne voulez pas de Session Manager.

1. 💻 `ssh-keygen -t ed25519 -f ~/.ssh/clevones-aws` (phrase de passe demandée : mettez-en une).
2. ☁️ CloudShell → *Actions* → *Upload file* → `~/.ssh/clevones-aws.pub` (la clé **publique**, jamais l'autre), puis :

   ```bash
   aws ec2 import-key-pair --key-name clevones-aws --public-key-material fileb://clevones-aws.pub
   aws ec2 authorize-security-group-ingress --group-id "$SG_ID" --protocol tcp --port 22 --cidr <VOTRE_IP>/32
   ```

   `<VOTRE_IP>` : l'adresse affichée par <https://ifconfig.me>. À refaire à chaque changement d'IP (et retirer l'ancienne règle).
3. Ajoutez `--key-name clevones-aws` à la commande `run-instances` de 1.4. **Gardez le rôle `AmazonSSMManagedInstanceCore`** : Session Manager reste votre accès de secours si SSH est coupé.
4. Connexion : 💻 `ssh -i ~/.ssh/clevones-aws ubuntu@<ELASTIC_IP>`.

### Contrôle de l'étape 1

1. ☁️ Réglages de l'instance :

   ```bash
   aws ec2 describe-instances --instance-ids "$INSTANCE_ID" --query 'Reservations[0].Instances[0].[State.Name,InstanceType,MetadataOptions.HttpTokens,IamInstanceProfile.Arn]' --output text
   aws ec2 describe-instance-attribute --instance-id "$INSTANCE_ID" --attribute disableApiTermination --query DisableApiTermination.Value
   aws ec2 describe-security-groups --group-ids "$SG_ID" --query 'SecurityGroups[0].IpPermissions[].[FromPort,IpRanges[0].CidrIp]' --output text
   aws ssm describe-instance-information --query 'InstanceInformationList[].[InstanceId,PingStatus]' --output text
   ```

   Attendu : `running t3.medium required …clevones-prod-ec2` ; `true` ; seulement `80` et `443` (plus `22 <VOTRE_IP>/32` avec l'alternative) ; `<INSTANCE_ID> Online`. L'enregistrement dans Session Manager peut prendre 5 à 10 minutes après le démarrage.
2. 🖥️ Console → EC2 → Instances → `clevones-prod` → **Connect** → **Session Manager** → **Connect**. Un terminal s'ouvre (utilisateur `ssm-user`, shell `sh`). Tapez :

   ```bash
   sudo -iu ubuntu
   cat /etc/os-release | head -2
   ```

   Attendu : `PRETTY_NAME="Ubuntu 24.04.x LTS"`. **Commencez chaque session par `sudo -iu ubuntu`** : vous travaillez ainsi toujours dans le même dossier personnel (`/home/ubuntu`), avec bash.

Que faire si… *le bouton Connect de Session Manager est grisé* : attendez 10 minutes ; puis vérifiez que l'instance porte bien le profil `clevones-prod-ec2` (*Actions* → *Security* → *Modify IAM role*) et que la ligne `IamInstanceProfile` du contrôle 1 n'est pas vide. Fleet Manager (*Systems Manager* → *Fleet Manager*) doit lister l'instance.

---

## Étapes 2 à 9 — Système, base, application, Nginx, DNS, HTTPS, recette

Suivez [`NOUVEAU-SERVEUR.md`](NOUVEAU-SERVEUR.md), étapes 2 à 9, avec ces différences.

| Guide commun | Sur AWS |
|---|---|
| bouton **SSH** de la console | 🖥️ session **Session Manager**, puis `sudo -iu ubuntu` (ou `ssh` avec l'alternative 1.6) |
| `e2-medium` / `e2-small` | `t3.medium` / `t3.small` |
| `<IP_STATIQUE>` | `<ELASTIC_IP>` |
| règle de pare-feu `clevones-allow-web` | Security Group `clevones-web` |
| « Se connecter au port série » | inutile avec Session Manager, qui ne passe ni par SSH ni par ufw |

**Étape 2 (socle système).** Pas de seconde session à ouvrir avec Session Manager : ni le durcissement SSH ni ufw ne peuvent couper cet accès, et le script le sait.

```bash
cd ~
git clone https://github.com/clevones11/clevones.com.git ~/clevones-install
cd ~/clevones-install
git checkout --detach <SHA>
sudo bash ops/bootstrap/10-system.sh --cloud=aws --dry-run
sudo bash ops/bootstrap/10-system.sh --cloud=aws
```

Avec `--cloud=aws` (accès Session Manager par défaut), ufw n'autorise **que 80 et 443** : SSH n'est pas ouvert, même depuis une IP précise. fail2ban n'exempte aucune plage Google. Sur une `t3.small`, ajoutez `--swap 2G`.
Avec l'alternative clé SSH (1.6) : ouvrez d'abord une **seconde** session `ssh`, puis
`sudo bash ops/bootstrap/10-system.sh --cloud=aws --acces ssh --ssh-depuis <VOTRE_IP>/32`.

**Contrôle étape 2** : `SOCLE_SYSTEME_OK` ; `ufw Status: active` avec **seulement** `80/tcp` et `443/tcp` (plus `22/tcp` depuis `<VOTRE_IP>` avec l'alternative) ; ligne `Agent SSM active`. Le reste comme dans le guide commun.

**Étapes 3 à 5** : identiques (`20-database.sh`, `30-app.sh --sha <SHA>`, `35-first-admin.sh`, `40-service.sh`). Après `sudo reboot` (étape 5), attendez une minute puis rouvrez une session Session Manager (et `sudo -iu ubuntu`). *`Killed` pendant `npm run build`* : `--swap 2G` à l'étape 2, ou passez l'instance en `t3.medium` (*Instance state* → *Stop*, *Actions* → *Instance settings* → *Change instance type*, *Start*).

**Étape 6** : contrôle depuis 💻 `curl -s -H 'Host: clevones.com' http://<ELASTIC_IP>/health`.

**Étape 7 (DNS Squarespace)** : identique, avec `<ELASTIC_IP>`. **Ne touchez ni aux MX ni aux TXT** de Namecheap Private Email.

**Étape 8 (HTTPS)** : identique ; `bash ops/bootstrap/60-verify.sh --ip <ELASTIC_IP>`. *certbot : « Timeout during connect »* : vérifiez le Security Group `clevones-web` (80 ouvert à `0.0.0.0/0`) et ufw.

**Étape 9 (recette)** : identique.

---

## Étape 10 — Sauvegardes S3 dès le premier jour

Ce qui est sauvegardé chaque jour à 02:15 UTC : la base `clevones_prod` (dump vérifié) et `.data/` (documents privés, preuves de paiement), **chiffrés** avec votre clé publique GPG, puis envoyés dans un **bucket S3 dédié**. La clé privée ne va **jamais** sur le serveur.

Sur AWS, le serveur écrit dans S3 avec les **identifiants temporaires du rôle de l'instance** (lus par IMDSv2, renouvelés automatiquement par AWS) : **aucune clé d'accès n'est stockée**, et l'**AWS CLI n'est pas nécessaire sur le serveur** (les requêtes sont signées par `curl`, déjà installé ; signature AWS SigV4 contrôlée avec le `curl` d'Ubuntu 24.04). L'AWS CLI sert seulement dans ☁️ CloudShell, où elle est déjà installée.

### 10.1 Clé de chiffrement (💻 ordinateur)

Identique au guide commun, § 10.1 : générez la paire GPG « Sauvegardes clevones.com », exportez la clé **publique**, rangez la clé **privée** sur deux supports hors ligne, notez l'empreinte. Si la paire existe déjà (créée pour Google Cloud), **réutilisez-la**.

### 10.2 Bucket et droits (☁️ CloudShell)

Le nom est unique au monde, sans point : par exemple `clevones-prod-sauvegardes-7k2q`. Dans la suite : `<BUCKET>`.

```bash
export AWS_REGION=<REGION> AWS_DEFAULT_REGION=<REGION>
cd ~/clevones-install && git pull --ff-only
BUCKET=<BUCKET>

aws s3api create-bucket --bucket "$BUCKET" --create-bucket-configuration LocationConstraint="$AWS_REGION"
aws s3api put-public-access-block --bucket "$BUCKET" --public-access-block-configuration \
  BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=true,RestrictPublicBuckets=true
aws s3api put-bucket-versioning --bucket "$BUCKET" --versioning-configuration Status=Enabled
aws s3api put-bucket-encryption --bucket "$BUCKET" --server-side-encryption-configuration \
  '{"Rules":[{"ApplyServerSideEncryptionByDefault":{"SSEAlgorithm":"AES256"},"BucketKeyEnabled":true}]}'
aws s3api put-bucket-lifecycle-configuration --bucket "$BUCKET" \
  --lifecycle-configuration file://ops/aws/sauvegardes-cycle-de-vie.json

# Le bucket refuse toute requête hors HTTPS.
sed "s/BUCKET_A_RENSEIGNER/$BUCKET/g" ops/aws/politique-bucket-sauvegardes.json > /tmp/politique-bucket.json
aws s3api put-bucket-policy --bucket "$BUCKET" --policy file:///tmp/politique-bucket.json

# Le rôle de l'instance peut ÉCRIRE dans clevones.com/ de ce bucket, rien d'autre (ni lire, ni lister, ni supprimer).
sed "s/BUCKET_A_RENSEIGNER/$BUCKET/g" ops/aws/politique-ecriture-sauvegardes.json > /tmp/politique-ecriture.json
aws iam put-role-policy --role-name clevones-prod-ec2 --policy-name clevones-sauvegardes-ecriture \
  --policy-document file:///tmp/politique-ecriture.json
```

Fichiers versionnés :

- [`ops/aws/sauvegardes-cycle-de-vie.json`](../../ops/aws/sauvegardes-cycle-de-vie.json) : équivalent de [`ops/gcs/sauvegardes-cycle-de-vie.json`](../../ops/gcs/sauvegardes-cycle-de-vie.json). Sauvegardes gardées **400 jours**, versions remplacées ou supprimées gardées **30 jours**, envois interrompus nettoyés après 7 jours.
- [`ops/aws/politique-ecriture-sauvegardes.json`](../../ops/aws/politique-ecriture-sauvegardes.json) : `s3:PutObject` (et l'annulation d'un envoi interrompu) sur `<BUCKET>/clevones.com/*` seulement.
- [`ops/aws/politique-bucket-sauvegardes.json`](../../ops/aws/politique-bucket-sauvegardes.json) : refus de toute requête non chiffrée en transit.

**Rétention.** Le rôle ne peut ni lire, ni lister, ni supprimer. Il pourrait, en théorie, réécrire un objet sous le même nom ; le **versionnement** garde alors l'ancienne version 30 jours, et la copie hebdomadaire hors d'AWS (10.4) couvre le reste. Les noms d'objets contiennent la date et l'heure, le script ne réécrit jamais un objet existant.

**Contrôle** : `aws s3api get-bucket-versioning --bucket "$BUCKET"` → `"Status": "Enabled"` ; `aws s3api get-public-access-block --bucket "$BUCKET"` → les quatre valeurs à `true` ; `aws iam list-role-policies --role-name clevones-prod-ec2` → `clevones-sauvegardes-ecriture`.

### 10.3 Installer et lancer (🖥️ serveur)

Envoyez la clé **publique** sur le serveur. Session Manager n'a pas de bouton d'envoi de fichier ; la clé publique est du texte, on la colle :

```bash
sudo -iu ubuntu
cat > ~/clevones-sauvegarde-publique.asc
```

Collez tout le contenu de `clevones-sauvegarde-publique.asc` (de `-----BEGIN PGP PUBLIC KEY BLOCK-----` à `-----END PGP PUBLIC KEY BLOCK-----`), appuyez sur **Entrée**, puis **Ctrl+D**. Ne collez **jamais** la clé privée : le script la refuserait.

```bash
cd ~/clevones-install
sudo bash ops/bootstrap/70-backups.sh --cloud=aws --bucket <BUCKET> --cle-publique ~/clevones-sauvegarde-publique.asc --dry-run
sudo bash ops/bootstrap/70-backups.sh --cloud=aws --bucket <BUCKET> --cle-publique ~/clevones-sauvegarde-publique.asc
```

Le script fait la même chose que sur Google Cloud (empreinte affichée, `/etc/clevones/backup.conf` sans secret, copie root des scripts, timer quotidien, première sauvegarde **avec test de restauration**), et en plus :

- lit la région de l'instance (IMDSv2) et l'écrit dans `backup.conf` (`--region <REGION>` si le bucket est dans une autre région) ;
- vérifie que l'instance porte un rôle, et que ce rôle **ne peut pas lister** le bucket (`LECTURE_REFUSEE_OK`) : une politique trop large est signalée et arrête le script.

**Contrôle serveur** : `SAUVEGARDES_OK`, avec `ROLE_INSTANCE clevones-prod-ec2`, `LECTURE_REFUSEE_OK`, `ACCES_BUCKET_OK s3://<BUCKET>`, `RESTORE_TEST_OK`, `TEMP_DB_DROPPED=…`, trois lignes `ENVOI_OK s3://<BUCKET>/clevones.com/<STAMP>/…` et le prochain déclenchement du timer.

Que faire si…

- *`aucun rôle IAM attaché à l'instance`* : étape 1.2 et profil de l'instance (*Actions* → *Security* → *Modify IAM role* → `clevones-prod-ec2`).
- *`métadonnées de l'instance (IMDSv2) inaccessibles`* : *Actions* → *Instance settings* → *Modify instance metadata options* → *Instance metadata service* **Enabled**, *IMDSv2* **Required**.
- *`envoi … refusé (HTTP 403)`* : politique `clevones-sauvegardes-ecriture` absente ou bucket mal orthographié (10.2) ; les droits IAM peuvent mettre une minute à s'appliquer.
- *`région incorrecte pour ce bucket`* : relancez avec `--region <région du bucket>`.
- *`le rôle de l'instance peut LISTER le bucket`* : une politique plus large est attachée au rôle (`aws iam list-attached-role-policies --role-name clevones-prod-ec2` doit montrer seulement `AmazonSSMManagedInstanceCore`, et `CloudWatchAgentServerPolicy` après l'étape 11).

### 10.4 Contrôle hors d'AWS (💻 ordinateur) — obligatoire

C'est ce test qui prouve qu'une sauvegarde est récupérable **même si le compte AWS disparaît**.

1. 🌐 Console → *S3* → `<BUCKET>` → `clevones.com/` → dossier `<STAMP>` le plus récent → cochez chaque fichier (`clevones_prod.dump.gpg`, `data.tar.gz.gpg`, `MANIFEST.sha256`) → **Download**.
2. Dans le dossier des téléchargements :

   ```bash
   gpg --output clevones_prod.dump --decrypt clevones_prod.dump.gpg
   gpg --output data.tar.gz --decrypt data.tar.gz.gpg
   sha256sum -c MANIFEST.sha256
   ```

   (Windows PowerShell : `Get-FileHash clevones_prod.dump, data.tar.gz` et comparez avec `MANIFEST.sha256`.)
3. Attendu : `clevones_prod.dump: OK` et `data.tar.gz: OK`.
4. Supprimez les fichiers **déchiffrés** ; gardez les `.gpg`.

**Copie hebdomadaire hors d'AWS, chiffrée.** Chaque semaine, téléchargez de la même façon le dossier `<STAMP>` le plus récent (fichiers `.gpg` + `MANIFEST.sha256`) sur votre ordinateur, puis sur un disque externe ou un autre stockage indépendant d'AWS. Les fichiers restent chiffrés (seule votre clé privée les ouvre). Gardez au moins les quatre dernières semaines. Notez la date dans la fiche.

**Test de restauration mensuel** (🖥️) : `sudo /usr/local/lib/clevones/clevones-backup.sh --restore-test`, puis notez date et résultat dans la fiche.

**Complément optionnel** : instantanés quotidiens du disque (*EC2* → *Lifecycle Manager* → politique sur le tag `Name=clevones-prod-disque`, 7 jours). Ils accélèrent une remise en route mais restent dans le même compte : ils ne remplacent pas 10.4.

---

## Étape 11 — Surveillance minimale (🌐 console, ☁️ CloudShell)

### 11.1 Disponibilité de `/health` : Route 53 health check

Solution retenue : un **health check Route 53**, la plus simple et la moins chère des solutions AWS pour ce besoin (quelques dollars par mois au plus selon les options ; vérifiez la [page de tarifs Route 53](https://aws.amazon.com/route53/pricing/)). Le DNS **reste chez Squarespace** : un health check ne demande pas de zone hébergée Route 53. (CloudWatch Synthetics ferait aussi l'affaire, mais coûte nettement plus à raison d'un test toutes les 5 minutes.)

1. Console → *Route 53* → *Health checks* → *Create health check* :
   - nom `clevones-health` ; *Endpoint* ; *Domain name* `clevones.com` ;
   - protocole **HTTPS**, port `443`, chemin `/health` ;
   - *Advanced configuration* → *String matching* : **Yes**, chaîne `"status":"ok"` ; intervalle *Standard (30 s)* ; seuil d'échec `3` ;
   - *Get notified when health check fails* : **Yes** → *New SNS topic* `clevones-alertes-disponibilite` → l'adresse surveillée.
2. AWS envoie un e-mail « AWS Notification – Subscription Confirmation » : cliquez **Confirm subscription**. Sans ce clic, aucune alerte n'arrive.
3. L'alarme et le sujet SNS sont créés dans la région **us-east-1** (Virginie du Nord), où vivent toutes les métriques Route 53 : c'est normal.

**Le certificat n'est pas vérifié** par un health check Route 53. Certbot le renouvelle seul (`certbot.timer`) ; contrôle mensuel : `bash ops/bootstrap/60-verify.sh` (échoue si le certificat expire dans moins de 14 jours) et `sudo certbot renew --dry-run` (🖥️).

### 11.2 Budget

Déjà en place (étape 0.5). Vérifiez chaque mois *Credits* et *Budgets*.

### 11.3 Espace disque : agent CloudWatch

La mémoire et le disque ne sont pas mesurés par défaut sur EC2 : il faut l'agent CloudWatch.

1. ☁️ Droit d'envoi des métriques pour le rôle de l'instance :

   ```bash
   aws iam attach-role-policy --role-name clevones-prod-ec2 \
     --policy-arn arn:aws:iam::aws:policy/CloudWatchAgentServerPolicy
   ```

2. 🌐 *Systems Manager* → *Run Command* → *Run command* → document `AWS-ConfigureAWSPackage` → *Action* `Install`, *Name* `AmazonCloudWatchAgent` → cible : *Choose instances manually* → `clevones-prod` → *Run*. Statut attendu : **Success**. (Le paquet est fourni et signé par AWS ; aucun téléchargement manuel.)
3. 🖥️ Configuration versionnée [`ops/aws/cloudwatch-agent-disque.json`](../../ops/aws/cloudwatch-agent-disque.json) (pourcentage utilisé de `/`, toutes les 5 minutes) :

   ```bash
   cd ~/clevones-install
   sudo /opt/aws/amazon-cloudwatch-agent/bin/amazon-cloudwatch-agent-ctl -a fetch-config -m ec2 -s \
     -c file:"$PWD/ops/aws/cloudwatch-agent-disque.json"
   sudo /opt/aws/amazon-cloudwatch-agent/bin/amazon-cloudwatch-agent-ctl -a status
   ```

   Attendu : `"status": "running"`.
4. 🌐 Après 10 minutes : *CloudWatch* (dans `<REGION>`) → *Alarms* → *Create alarm* → *Select metric* → `clevones` → `InstanceId, fstype, path` → `disk_used_percent` de `clevones-prod` →
   - statistique *Maximum*, période 5 minutes ; condition **≥ 90** ;
   - *Missing data* : **Treat missing data as bad (breaching)** (l'arrêt de l'agent ou du serveur alerte aussi) ;
   - notification : *Create new topic* `clevones-alertes` → l'adresse surveillée (confirmez l'e-mail d'abonnement) ;
   - nom `clevones-disque-90`.

Sans agent : contrôle manuel hebdomadaire `df -h /` (🖥️), qui doit rester sous 90 %.

### 11.4 Sauvegardes

Contrôle hebdomadaire (🖥️) : `sudo cat /var/backups/clevones.com/DERNIERE_SAUVEGARDE_OK` doit dater de moins de 36 heures ; en cas de doute `sudo journalctl -u clevones-backup -n 50 --no-pager`. La copie hebdomadaire hors d'AWS (10.4) le vérifie aussi : le dossier `<STAMP>` du jour doit exister dans le bucket.

### 11.5 Panne matérielle

Console → EC2 → `clevones-prod` → onglet *Status and alarms* : la **récupération automatique simplifiée** d'AWS redémarre l'instance sur un autre matériel en cas de panne du matériel sous-jacent (comportement par défaut sur `t3`). Pour en être prévenu : *Actions* → *Monitor and troubleshoot* → *Manage CloudWatch alarms* → *Create* → métrique *Status check failed: system*, notification vers `clevones-alertes`.

**Contrôle** : e-mails d'abonnement confirmés ; le health check est vert (*Route 53* → *Health checks*) ; arrêter le service une minute (`sudo systemctl stop clevones-web`, puis `start`) déclenche un e-mail d'alerte dans les minutes qui suivent, puis un retour à la normale.

---

## Étape 12 — Retour possible vers Google Cloud (plus tard)

Quand le compte Google Cloud sera de nouveau utilisable :

1. **Sauvegarde fraîche** sur AWS (🖥️) : `sudo /usr/local/lib/clevones/clevones-backup.sh --restore-test`, puis téléchargement et déchiffrement hors d'AWS (10.4).
2. **VM Google Cloud** : guide commun [`NOUVEAU-SERVEUR.md`](NOUVEAU-SERVEUR.md), étapes 0 à 6, avec le **même `<SHA>`** que sur AWS (scripts sans `--cloud`, Google Cloud par défaut).
3. **Restauration** sur la VM : base (`pg_restore` du dump déchiffré dans `clevones_prod`, service arrêté) et `.data/` (`tar -xzf data.tar.gz` dans `/home/clevones/apps/clevones.com`, propriétaire `clevones`). La procédure pas à pas fera l'objet d'une tâche dédiée (script de restauration complète) ; en attendant, `docs/BACKUPS.md`.
4. **Bascule DNS** chez Squarespace : A de `@` (et `www` s'il est en A) → IP statique Google. MX et TXT inchangés. Attendez le TTL ; `60-verify.sh --ip <IP_STATIQUE>` doit afficher `CONTROLES_PUBLICS_OK`, puis certbot sur la VM.
5. **Sauvegardes GCP** : guide commun, étape 10 ; premier test de restauration réussi.
6. **Arrêt d'AWS**, seulement après quelques jours sans incident : dernière copie hors d'AWS ; instance arrêtée (*Stop*), puis retrait de la protection et suppression ; volume `clevones-prod-disque` et Elastic IP **libérés** (ils restent facturés sinon) ; bucket gardé ou vidé selon votre décision ; health check et alarmes supprimés. Le compte AWS peut rester ouvert (sans ressource, il ne coûte rien).

---

## Mettre à jour l'application plus tard

Comme dans le guide commun (§ « Mettre à jour l'application plus tard »), dans une session Session Manager ouverte par `sudo -iu ubuntu`.

## Références

- Guide commun (Google Cloud) : [`NOUVEAU-SERVEUR.md`](NOUVEAU-SERVEUR.md) · Fiche : [`FICHE-SERVEUR.md`](FICHE-SERVEUR.md)
- Durcissement : `docs/security/PRODUCTION-HARDENING.md` · Sauvegardes : `docs/BACKUPS.md` · MFA : `docs/ADMIN_MFA.md`
