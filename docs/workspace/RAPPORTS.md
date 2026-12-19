# Espace équipe : rapports d'activité

Adresse : `https://workspace.clevones.com` (après la mise en production). En développement : `/workspace`.

Page 1 : travailleurs. Page 2 : direction. Page 3 : administration technique.

---

## 1. Pour les travailleurs

### Première connexion

1. L'administrateur crée votre compte et vous donne votre adresse et votre mot de passe.
2. Installez une application d'authentification sur votre téléphone (Google Authenticator ou Microsoft Authenticator).
3. Ouvrez l'espace équipe, connectez-vous, puis touchez **Configurer la MFA**.
4. Scannez le QR code, ou copiez la clé dans l'application. Saisissez le code à 6 chiffres.
5. **Notez les codes de récupération** sur papier. Ils ne s'affichent qu'une fois et vous dépannent si vous perdez votre téléphone.
6. **Choisissez votre mot de passe.** L'administrateur connaît celui qu'il vous a donné : l'espace n'est accessible qu'après ce changement. Au moins 12 caractères, avec une minuscule, une majuscule, un chiffre et un caractère spécial, sans votre nom ni votre adresse.

Ensuite, chaque connexion demande votre mot de passe et un code.

### Envoyer un rapport

1. Sur l'accueil, choisissez **Mon rapport du jour** ou **Mon rapport de la semaine**, puis **Commencer**.
2. Décrivez vos activités (obligatoire), vos résultats, vos blocages et les prochaines étapes.
3. Remplissez les indicateurs qui vous concernent. Laissez les autres vides.
4. Touchez **Enregistrer le brouillon** pour finir plus tard, ou **Envoyer à la direction**.

À savoir :

- Un seul rapport par jour et un seul par semaine. Vous pouvez rattraper les 60 derniers jours.
- Après l'envoi, le rapport n'est plus modifiable, sauf si la direction demande une correction. Il apparaît alors dans **Corrections demandées**, avec le commentaire.
- Si vous donnez un chiffre dans le rapport de semaine, il **remplace** la somme de vos rapports du jour pour cet indicateur. Donnez donc le total de la semaine, ou laissez vide.
- Vous seul et la direction voyez vos rapports, brouillons compris. Vos collègues ne les voient pas.
- La session se ferme après 2 heures sans activité. Enregistrez un brouillon si vous faites une pause.

---

## 2. Pour la direction

| Page | Usage |
|---|---|
| **Accueil** | rapports envoyés qui attendent une relecture |
| **Rapports** | liste avec filtres par personne, type, statut et dates ; export CSV |
| **Semaine** | totaux par indicateur et par personne, rapports manquants, comparaison aux objectifs |
| **Réglages** | objectifs de la semaine, catalogue d'indicateurs |

### Relire un rapport

- **Valider le rapport** : décision finale.
- **Demander une correction** : le commentaire est obligatoire. L'auteur peut de nouveau modifier et renvoyer.
- **Commenter** : sans changer le statut.

### Comprendre le tableau de bord

- Seuls les rapports **envoyés** ou **validés** comptent. Un rapport renvoyé en correction sort des totaux jusqu'à son nouvel envoi.
- Une semaine est complète avec un rapport de semaine, ou cinq rapports du jour du lundi au vendredi. Sinon la personne est dans **Rapports manquants**.
- L'objectif de l'équipe est celui fixé pour « Toute l'équipe ». À défaut, c'est la somme des objectifs personnels.

### Objectifs et indicateurs

Dans **Réglages**, choisissez la semaine et la personne (ou toute l'équipe), puis saisissez les valeurs. Un champ vide retire l'objectif.

Un indicateur ne se supprime pas : désactivez-le. Il disparaît des nouveaux rapports et les anciens chiffres restent.

### Exporter

Un code MFA de moins de 10 minutes est demandé. Chaque export est journalisé (qui, quand, filtres, nombre). Le fichier contient des données internes : ne le transférez pas par WhatsApp.

---

## 3. Pour l'administrateur technique

### Comptes et rôles

Console `/admin/users` sur le site principal, avec un code MFA récent. Aucune inscription libre.

| Rôle dans l'espace équipe | Peut |
|---|---|
| `STAFF_MEMBER` | créer et modifier ses rapports, voir uniquement les siens |
| `STAFF_MANAGER` | tout voir, commenter, valider, tableau de bord, réglages, export |
| aucun | rien : un `ADMIN` ou `SUPER_ADMIN` sans rôle ne peut pas se connecter à l'espace équipe |

- Un `STAFF_MANAGER` ne rédige pas de rapport : personne ne valide le sien.
- Seul un `SUPER_ADMIN` attribue ou retire `STAFF_MANAGER`. Chaque changement est journalisé (`STAFF_ROLE_CHANGED`).
- Tout compte créé dans la console (ou par l'API `/api/admin/users`) doit **changer son mot de passe** à la première connexion, après la MFA (T105). D'ici là, la console, l'espace équipe et le portail refusent tout autre accès. Le changement révoque les autres sessions et est journalisé (`PASSWORD_CHANGED`, `PASSWORD_CHANGE_FAILED`). Les comptes créés avant T105, et le premier `SUPER_ADMIN` créé par `35-first-admin.sh`, ne sont pas concernés.
- **Téléphone perdu ou mot de passe oublié** (T106) : dans `/admin/users`, le `SUPER_ADMIN` ouvre « Réinitialiser l'accès » sur la ligne du compte d'équipe. Il faut d'abord confirmer son identité (step-up MFA, valable 10 minutes).
  - *MFA* : supprime l'authentificateur et les codes de récupération ; la personne configure une nouvelle MFA à sa prochaine connexion.
  - *Mot de passe* : en fixe un provisoire, à transmettre de vive voix ou par un autre canal que l'e-mail. La personne le remplace par le sien juste après la MFA.
  - Toutes ses sessions sont fermées, ses connexions en cours annulées, et l'opération est journalisée (`STAFF_ACCESS_RESET`, sans mot de passe).
  - Réservé au `SUPER_ADMIN` ; impossible sur un `SUPER_ADMIN`, sur soi-même ou sur un compte désactivé.
- Retirer un rôle ou désactiver un compte ferme l'accès à la requête suivante.
- Un compte d'équipe n'entre ni dans le portail client ni dans la console.

**Limite actuelle** : aucune interface ne réinitialise la MFA ni le mot de passe. Une personne qui perd son téléphone **et** ses codes de récupération a besoin d'un nouveau compte, avec une autre adresse.

### Journal d'audit

Le journal garde les identifiants et les actions (`REPORT_CREATED`, `REPORT_UPDATED`, `REPORT_SUBMITTED`, `REPORT_CHANGES_REQUESTED`, `REPORT_REVIEWED`, `REPORT_COMMENTED`, `REPORTS_EXPORTED`, `METRIC_SAVED`, `WEEKLY_TARGETS_SAVED`). Jamais le texte d'un rapport ou d'un commentaire.

### Conservation

La durée de conservation est une **décision du propriétaire, non prise**. La commande de purge compte sans rien supprimer, et n'est jamais lancée automatiquement :

```bash
npm run data:purge-reports -- --older-than=24
```

La suppression réelle demande `--apply`, après une sauvegarde de la base.

### Code

- Lecture des rapports : uniquement [`lib/workspace/access.ts`](../../lib/workspace/access.ts). Un test échoue si un autre fichier les lit.
- Permissions : [`lib/workspace/roles.ts`](../../lib/workspace/roles.ts). Statuts : [`lib/workspace/status.ts`](../../lib/workspace/status.ts). Hôtes : [`lib/workspace/host.ts`](../../lib/workspace/host.ts).
- Pièces jointes : non livrées. Le dossier de stockage privé existe, mais le modèle `Document`, l'envoi et les droits d'accès sont ceux du portail client : pas réutilisable tel quel. Tâche séparée.

### Après la mise en production

La phrase publique « nous utilisons nos propres applications » (`TEAM_USES_OWN_APPS`, `lib/constants/company.ts`) reste **désactivée**. L'activer seulement quand l'équipe utilise réellement ce module en production.
