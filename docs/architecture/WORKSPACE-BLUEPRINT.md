# Blueprint — Workspace CLEVONE

Tâche X200 : T086 (phase 8). Document de conception : le code livré est décrit dans l'encadré ci-dessous. Les lots d'exécution sont créés au registre X200 (§ 10) avec le statut `À_FAIRE`.

> **État au 2026-12-12 (T097)** — Phase 1 **implémentée et testée, non déployée** : espace Équipe et rapports d'activité. Guide : [`docs/workspace/RAPPORTS.md`](../workspace/RAPPORTS.md).
>
> - **W1** : option A retenue pour l'équipe, `workspace.clevones.com`, activée par `WORKSPACE_HOST`.
> - **Type de compte** (§ 4.1) : livré tel que conçu, avec une contrainte en base : un compte `EXTERNAL` ne peut porter aucun rôle d'équipe.
> - **Rôles** (§ 4.3) : deux rôles fixes (`User.staffRole` : `STAFF_MEMBER`, `STAFF_MANAGER`) et une table de permissions dans le code (`lib/workspace/roles.ts`). Les tables RBAC attendent le premier module qui en a besoin (T091).
> - **Secret de session** (§ 3) : `AUTH_SECRET` commun, avec une audience JWT et un cookie propres à l'espace. Le secret séparé reste à faire avant d'ouvrir l'espace externe.
>
> **Suite** : organisations et isolation (T087), invitations et inscription (T088, décision **W2**), espace Clients et Partenaires sur son propre hôte (T089, décision **W3**), puis CLEVONE DMS (T091, décision **W4**). Aussi : pièces jointes des rapports, réinitialisation de la MFA et du mot de passe par un administrateur.

## 1. Vision

Un Workspace CLEVONE en **deux espaces strictement séparés** :

| Espace | Public | Contenu |
|---|---|---|
| **Espace Équipe** (interne) | travailleurs de CLEVONE SARL | systèmes de gestion internes : CLEVONE DMS (ventes, stocks, facturation, rapports), documents, puis autres modules |
| **Espace Clients et Partenaires** (externe) | clients et partenaires, inscrits eux-mêmes ou invités par CLEVONE | commandes, documents, factures, paiements, demandes |

Principe directeur : une faille ou une session volée côté clients ne doit **jamais** ouvrir l'espace équipe.

## 2. Domaines et isolation (décision W1)

### Option A (recommandée) — deux hôtes

- `workspace.clevones.com` : Espace Équipe.
- `clients.clevones.com` : Espace Clients et Partenaires.

Avantages :

- Cookies séparés par construction : un cookie `__Host-` est lié à un seul hôte, sans attribut `Domain`. Une session client n'est jamais envoyée à l'hôte équipe.
- CSP, en-têtes et limites de débit réglables par espace (l'espace équipe peut être plus strict : pas d'auto-inscription, restriction IP éventuelle, MFA obligatoire).
- Surface d'attaque séparée : on peut ultérieurement placer l'espace équipe derrière une protection réseau supplémentaire (Cloudflare Access, VPN, liste d'IP) sans toucher aux clients.
- Phishing plus facile à expliquer : deux noms nettement différents.

Inconvénients : deux enregistrements DNS, deux certificats (ou un certificat multi-noms), deux blocs Nginx.

### Option B — un hôte, deux zones

- `workspace.clevones.com/equipe` et `workspace.clevones.com/clients`.

Avantages : un seul certificat et un seul bloc Nginx.
Inconvénients : un seul « origin » navigateur — un XSS dans la zone clients peut lire les pages de la zone équipe (même origine) ; cookies distincts seulement par `Path`, qui n'est **pas** une frontière de sécurité ; CSP commune.

### Noms à éviter

Ne pas nommer deux espaces « workspace » et « workplace » : une lettre de différence crée de la confusion et facilite l'hameçonnage (`workplace-clevones.com`…). De même, éviter des noms trop proches entre eux.

### Règles communes (A ou B)

- Cookies host-only `__Host-*` (`Secure`, `Path=/`, sans `Domain`), `HttpOnly`, `SameSite=Strict`.
- **Jamais** de cookie `Domain=.clevones.com` : il serait envoyé au site public et à tous les sous-domaines.
- Le site public `clevones.com` ne partage aucun cookie avec le Workspace.
- Audiences JWT distinctes par espace (comme aujourd'hui `clevones-admin` / `clevones-portal`).

**Recommandation : option A.**

## 3. Architecture applicative

| Critère | 1. Même dépôt, même application Next.js, routage par hôte dans `middleware.ts` | 2. Applications séparées (deux déploiements) |
|---|---|---|
| Coût | faible : un build, un processus, une base | plus élevé : deux builds, deux services, configuration en double |
| Sécurité | bonne si le middleware refuse toute route d'un espace servie sur l'autre hôte ; le code des deux espaces cohabite dans le même processus | meilleure isolation (processus, secrets, dépendances) |
| Déploiement | un seul pipeline, migrations communes | deux pipelines à synchroniser sur un schéma partagé |
| Maintenance | composants, auth et CI partagés ; X200 inchangé | duplication ou paquet partagé à créer |

**Recommandation : option 1 au départ**, avec des garde-fous qui préparent une séparation future :

- `middleware.ts` associe chaque hôte à un espace ; une route `app/(equipe)/**` demandée sur `clients.clevones.com` (et inversement) renvoie 404.
- Secrets de session différents par espace (`AUTH_SECRET_TEAM`, `AUTH_SECRET_CLIENTS`), pour qu'une fuite de l'un n'ouvre pas l'autre.
- Aucun import croisé entre `lib/workspace/team/**` et `lib/workspace/clients/**` (règle ESLint `no-restricted-imports`).
- Réévaluer la séparation en deux applications quand l'espace équipe portera la comptabilité ou des données RH.

## 4. Modèle de données cible

Toutes les migrations sont **additives** (CREATE TABLE, ADD COLUMN avec défaut ou nullable, index). Aucune suppression, aucun renommage destructif.

### 4.1 Type de compte

Chemin sans rupture depuis `UserRole` (`SUPER_ADMIN`, `ADMIN`, `USER`) :

1. Ajouter `User.accountType` (`STAFF` | `EXTERNAL`), **défaut calculé par migration** : `SUPER_ADMIN`/`ADMIN` → `STAFF`, `USER` → `EXTERNAL`.
2. Conserver `UserRole` tel quel : il reste le rôle de la **console d'administration** (`/admin`).
3. Les permissions métier ne passent plus par `UserRole` mais par le RBAC (§ 4.3) pour le personnel, et par `Membership.role` pour les externes.
4. Invariant vérifié côté serveur : `EXTERNAL` ne peut jamais recevoir un rôle interne ni `ADMIN`/`SUPER_ADMIN`.

### 4.2 Organisations (clients et partenaires)

```prisma
enum OrganizationType   { CLIENT PARTNER }
enum OrganizationStatus { PENDING ACTIVE SUSPENDED CLOSED }
enum MembershipRole     { OWNER MEMBER READ_ONLY }

model Organization {
  id         String             @id @default(cuid())
  legalName  String
  tradeName  String?
  rccm       String?            // facultatif
  nationalId String?            // ID Nat., facultatif
  type       OrganizationType
  status     OrganizationStatus @default(PENDING)
  createdAt  DateTime           @default(now())
  updatedAt  DateTime           @updatedAt
  memberships Membership[]
  @@index([type, status])
}

model Membership {
  id             String         @id @default(cuid())
  userId         String
  organizationId String
  role           MembershipRole @default(MEMBER)
  createdAt      DateTime       @default(now())
  @@unique([userId, organizationId])
  @@index([organizationId])
}
```

W3 : clients et partenaires partagent le même espace externe ; seul `Organization.type` les distingue (menus et droits adaptés).

### 4.3 Rôles internes et permissions (RBAC)

```prisma
model StaffRole       { id String @id @default(cuid()); key String @unique; label String }   // direction, ventes, comptabilite, logistique, support…
model Permission      { id String @id @default(cuid()); key String @unique }                  // ex. "sales.order.read", "billing.invoice.issue"
model StaffRolePermission { roleId String; permissionId String; @@id([roleId, permissionId]) }
model StaffAssignment { userId String; roleId String; createdAt DateTime @default(now()); @@id([userId, roleId]) }
```

- Permissions stockées en base, **vérifiées côté serveur** par un helper unique `requirePermission(actor, "billing.invoice.issue")`.
- Liste des permissions versionnée dans le code (seed) ; l'interface ne crée pas de permission arbitraire.
- Attribution d'un rôle interne : step-up MFA + journal d'audit.

### 4.4 Invitations

```prisma
model Invitation {
  id             String          @id @default(cuid())
  email          String
  organizationId String?         // null pour une invitation STAFF
  accountType    String          // STAFF | EXTERNAL
  membershipRole MembershipRole?
  staffRoleKey   String?
  tokenHash      String          @unique   // SHA-256 du jeton ; le jeton brut n'est jamais stocké
  expiresAt      DateTime
  acceptedAt     DateTime?
  revokedAt      DateTime?
  invitedById    String
  createdAt      DateTime        @default(now())
  @@index([email])
}
```

Jeton : 32 octets aléatoires, envoyé une seule fois par e-mail, haché en base, usage unique, expiration 72 h.

### 4.5 Rattachement progressif de l'existant

| Modèle | Ajout | Étape |
|---|---|---|
| `Document` | `organizationId String?` + index | W-1 |
| `ServiceOrder` | `organizationId String?` + index | W-1 |
| `Invoice` | `organizationId String?` + index | W-1 |
| `Payment` | `organizationId String?` + index | W-1 |
| `AuditLog` | `organizationId String?` + index | W-1 |

Colonnes **nullable** d'abord ; script de rattachement (un utilisateur USER existant → une organisation créée pour lui) ; passage en obligatoire seulement plus tard, par une migration séparée validée par le propriétaire.

## 5. Parcours

### 5.1 Auto-inscription (décision W2)

1. Formulaire : raison sociale, type (client / partenaire), nom, e-mail professionnel, mot de passe, acceptation des conditions d'utilisation et de la politique de confidentialité (case non cochée par défaut, version des conditions enregistrée).
2. Anti-robot sans service tiers : champ piège + délai minimal de saisie + limitation de débit persistante par IP (`RateLimitBucket`) ; un CAPTCHA tiers serait une nouvelle dépendance (décision propriétaire).
3. E-mail de vérification (jeton haché, 24 h). Réponse identique que l'adresse existe ou non.
4. Compte `PENDING`, organisation `PENDING`.
5. Validation par CLEVONE (personnel habilité, step-up) → `ACTIVE`. Refus → `CLOSED` avec motif interne.
6. Recommandation : **vérification de l'e-mail + validation par CLEVONE** (pas d'auto-inscription libre).

### 5.2 Invitation par CLEVONE

Création de l'organisation → invitation par e-mail → l'invité choisit son mot de passe (jeton à usage unique) → MFA **proposée** (bandeau) → accès.

### 5.3 Comptes de l'équipe

Création par un administrateur seulement (invitation `STAFF`), **MFA obligatoire** à la première connexion (enrôlement forcé, comme la console admin depuis T086), jamais d'auto-inscription.

### 5.4 Mot de passe oublié

Jeton à usage unique (haché), expiration 30 min, **réponse identique** que le compte existe ou non, limitation de débit par IP et par adresse, révocation de toutes les sessions à la réinitialisation (`User.sessionVersion`), e-mail de notification. Pour le personnel : la MFA reste exigée après la réinitialisation.

## 6. Exigences de sécurité

- **Isolation entre organisations** : chaque requête sur des données client passe par un helper unique, par exemple `scopedPrisma(actor)`, qui ajoute `organizationId IN (organisations du membre)` ; aucune requête directe `prisma.invoice.findMany` dans le code de l'espace clients (règle ESLint + revue).
- **Tests d'isolation automatiques** (CI, `db_integration`) : deux organisations A et B, chaque route et chaque helper de lecture/écriture interrogé par un membre de A sur un identifiant de B → 404 (jamais 403, pour ne pas confirmer l'existence).
- MFA obligatoire pour l'équipe ; recommandée pour les clients, obligatoire pour le rôle `OWNER` d'une organisation après une phase de transition.
- Step-up MFA (10 min) pour : invitations, changements de rôle, export, suppression, décisions de paiement.
- Journal d'audit par organisation (`AuditLog.organizationId`), consultable par le `OWNER` pour sa propre organisation.
- Export des données d'une organisation (JSON + fichiers) et suppression sur demande, avec délai de grâce et conservation légale des factures.
- Limitation de débit persistante sur toutes les routes publiques (inscription, connexion, mot de passe oublié, invitation).
- En-têtes et CSP à nonce identiques à T086, par hôte.

## 7. Modules internes (décision W4)

Feuille de route proposée :

1. **CLEVONE DMS** — ventes (devis, commandes), stocks (articles, mouvements), facturation (factures, avoirs, paiements reliés à la passerelle existante), rapports.
2. Documents internes (réutilise `Document` + ACL).
3. Autres modules **à définir par la direction** (achats, RH, logistique, support…).

## 8. Migration depuis l'existant

| Existant | Devenir proposé |
|---|---|
| `/portal` (USER, documents, paiements) | devient l'**Espace Clients et Partenaires** sur `clients.clevones.com` ; `/portal` sur `clevones.com` redirige (301) vers le nouvel hôte pendant 12 mois |
| `/admin` (console : utilisateurs, CMS, paiements, X200) | reste une **console d'administration distincte**, réservée à quelques comptes `SUPER_ADMIN`/`ADMIN`, sur `workspace.clevones.com/admin` ; elle n'est pas fusionnée avec les modules métier |
| Comptes `USER` | `accountType = EXTERNAL`, rattachés à une organisation créée automatiquement |
| Comptes `ADMIN`/`SUPER_ADMIN` | `accountType = STAFF` ; rôles internes attribués ensuite |

Raison de garder `/admin` distinct : les pouvoirs d'administration (créer des comptes, gérer la gouvernance X200, approuver des paiements) ne doivent pas être accordés à tous les membres de l'équipe qui utilisent CLEVONE DMS.

## 9. Étapes humaines

1. DNS : enregistrements `A`/`AAAA` (ou `CNAME`) pour `workspace.clevones.com` et `clients.clevones.com` (option A).
2. Certificats TLS : `certbot --nginx -d workspace.clevones.com -d clients.clevones.com`.
3. Nginx : deux `server` (un par hôte), mêmes règles que `docs/security/PRODUCTION-HARDENING.md` § 6 ; HSTS déjà en `includeSubDomains`.
4. Textes juridiques : conditions d'utilisation du Workspace, politique de confidentialité mise à jour, registre des traitements. **Conformité à la protection des données en RDC : à faire valider par un juriste.**
5. Fournisseur d'e-mail transactionnel (vérification, invitations, mot de passe oublié) : aujourd'hui aucun fournisseur réel n'est configuré (audit M8) ; décision et secrets hors Git.
6. Décisions W1 à W4.

## 10. Découpage en lots (registre X200)

| ID | Lot | Dépendances | Contenu |
|---|---|---|---|
| T087 | W-1 Modèle de données et isolation | décision W1 | `Organization`, `Membership`, `User.accountType`, `organizationId` nullable, helper `scopedPrisma`, tests d'isolation A/B |
| T088 | W-2 Invitation et auto-inscription | T087, W2, fournisseur e-mail | `Invitation`, vérification d'e-mail, validation CLEVONE, mot de passe oublié |
| T089 | W-3 Espace clients | T087, T088 | hôte `clients`, migration de `/portal`, commandes/documents/factures/paiements par organisation |
| T090 | W-4 Espace équipe et RBAC | T087 | hôte `workspace`, `StaffRole`/`Permission`, `requirePermission`, MFA obligatoire |
| T091 | W-5 Premier module DMS | T090, W4 | ventes, stocks, facturation, rapports (premier incrément : ventes) |

Ces tâches sont créées avec `requiresHuman: true` tant que les décisions W1–W4 ne sont pas prises : AUTOPLAN ne les exécutera pas d'office.

## 11. Décisions en attente

| ID | Question | Recommandation |
|---|---|---|
| W1 | Option A (deux hôtes) ou B (un hôte), noms définitifs | A : `workspace.clevones.com` (équipe) + `clients.clevones.com` (clients et partenaires) |
| W2 | Auto-inscription libre ou validée | Vérification de l'e-mail + validation par CLEVONE |
| W3 | Clients et partenaires dans le même espace | Oui, même espace externe, `Organization.type` CLIENT / PARTNER |
| W4 | Modules internes après CLEVONE DMS | À définir par la direction |
