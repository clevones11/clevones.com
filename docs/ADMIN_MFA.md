# Authentification multifacteur administrateur

Ce document décrit l'exploitation de la MFA TOTP pour la console `/admin`. Il ne contient aucun secret, aucune clé et aucune commande destructive.

La matrice des rôles SUPER_ADMIN / ADMIN / USER et les contrôles d'accès `/admin` sont dans `docs/ROLES_AND_PERMISSIONS.md` (T013).

## Architecture

La connexion mot de passe ne crée **pas** de session administrateur lorsque `User.mfaEnabled` est vrai. Le serveur :

1. vérifie e-mail, mot de passe, rôle et statut `ACTIVE` ;
2. refuse toute session tant que le secret MFA est absent ou encore `pending` ;
3. révoque les challenges précédents, crée un enregistrement `MfaChallenge` (cinq minutes, `failureCount` côté base) ;
4. pose un cookie HttpOnly `admin_mfa_challenge` contenant un JWT HS256 (`sub`, `jti`, `iat`, `exp`, `purpose`, `iss`, `aud`, `typ`). Le JWT ne transporte pas `failureCount`.

La page `/admin/login/mfa` relit le cookie, vérifie le JWT, puis recharge le challenge **et** le compte en base. Un JWT encore valide ne restaure pas un challenge consommé, révoqué, expiré ou bloqué.

La validation TOTP ou recovery :

- revérifie rôle, statut et MFA active côté serveur ;
- consomme atomiquement le step TOTP (`lastUsedStep < step`) ou le recovery code (`id + secretId + usedAt null`) ;
- consomme le challenge dans la même transaction ;
- pose ensuite seulement le cookie de session administrateur.

L'enrôlement concerne chaque compte pour lui-même ; la désactivation est réservée au `SUPER_ADMIN` sur **son propre** compte. Les server actions ignorent tout identifiant client : elles utilisent la session serveur.

## Variables requises

| Variable | Rôle |
| --- | --- |
| `AUTH_SECRET` | HMAC des JWT de session et de challenge, et empreinte des sujets de rate limit. Minimum 32 caractères. |
| `MFA_ENCRYPTION_KEY` | Clé AES-256-GCM / HMAC recovery, 32 octets en Base64 canonique. Obligatoire en production (fail-closed au démarrage Node). |
| `MFA_ISSUER` | Libellé TOTP affiché dans l'application d'authentification. Défaut : `CLEVONES`. |
| `APP_ORIGIN` | Origine canonique des redirections. HTTPS obligatoire en production. |
| `DATABASE_URL` | PostgreSQL applicatif. Ne jamais l'utiliser pour les tests MFA. |
| `TEST_DATABASE_URL` | Uniquement `npm run test:mfa:postgres`. Base locale ou éphémère dont le nom contient `test`, `tmp`, `mfa` ou `t00`. |

Les valeurs réelles restent hors dépôt. `.env.example` ne contient que des valeurs vides ou fictives.

Les noms et emplacements (sans valeurs) sont dans `docs/SECRETS.md` (T010). Ne jamais coller une clé réelle ici.

## Génération de `MFA_ENCRYPTION_KEY` hors dépôt

Générer la clé sur un poste d'exploitation, hors Git :

```bash
openssl rand -base64 32
```

Contrôler que la sortie fait 44 caractères, se termine par `=` et ne contient pas d'espace. La coller uniquement dans le secret d'environnement du runtime. Ne jamais la journaliser, la coller dans un ticket ou la committer.

## Enrôlement forcé (ADMIN et SUPER_ADMIN)

La MFA est obligatoire (T086). Aucun drapeau ni mode de test ne la contourne.

1. E-mail et mot de passe sur `/admin/login`. Sans MFA active, aucune session console n'est créée : un jeton signé, à usage unique, de dix minutes (`admin_mfa_enroll`, ligne `MfaChallenge` de but `admin-enroll`) n'ouvre que `/admin/login/mfa/setup`.
2. « Configurer la MFA », puis QR code ou clé manuelle.
3. Un code TOTP valide active la MFA, consomme le jeton et crée la session dans le même parcours.
4. Les codes de récupération sont affichés **une seule fois**, sur cette page.

Cinq codes faux invalident le jeton. Risque résiduel : tant qu'un compte n'est pas enrôlé, celui qui connaît son mot de passe peut l'enrôler. Enrôler chaque compte dès le déploiement.

## Step-up (10 minutes)

L'heure du dernier second facteur est portée par la session signée (`mfa_at`). Au-delà de dix minutes, ces actions exigent `/admin/security/step-up` : création et désactivation d'utilisateur, droits sur documents, décisions et activations de paiement, actions humaines X200 (hors aperçu). Désactiver la MFA et régénérer les codes exigent un code dans le formulaire même. Un ADMIN ne peut pas désactiver sa MFA ; un SUPER_ADMIN doit fournir mot de passe et code, puis est déconnecté.

## MFA du portail

Facultative, dans `/portal/security` ; recommandée par un bandeau. Une fois active, la connexion passe par `/sign-in/mfa`.

## Procédure de secours (propriétaire)

1. Téléphone perdu : utiliser un code de récupération sur `/admin/login/mfa`, puis régénérer les codes.
2. Codes perdus aussi : depuis la console du serveur, sauvegarder la base, créer un autre SUPER_ADMIN avec `npm run admin:create` (`ALLOW_ADMIN_CREATE_IN_PRODUCTION=true` le temps de la commande), se connecter avec lui et s'enrôler.
3. Le compte bloqué reste à traiter par un opérateur habilité, selon un runbook hors dépôt.

## Connexion TOTP et recovery

1. E-mail et mot de passe sur `/admin/login`.
2. Redirection vers `/admin/login/mfa` (cookie de challenge, pas de session).
3. Saisir un code TOTP à 6 chiffres **ou** un code de récupération.
4. En cas de succès : session administrateur, cookie de challenge effacé (mêmes attributs).
5. Cinq échecs sur le challenge, ou le plafond persistant user/IP, bloquent les nouvelles tentatives.

Les messages d'erreur restent génériques. Ils ne confirment pas l'existence d'un compte.

## Migration Prisma

Fichier : `prisma/migrations/20260904191500_add_admin_mfa/migration.sql`.

La migration est **additive** : tables `UserMfaSecret`, `MfaChallenge`, `MfaRateLimit`, `MfaRecoveryCode`, index, uniques et cascades. Elle ne supprime ni ne réinitialise les utilisateurs existants. `User.mfaEnabled` reste `false` par défaut.

T005 (2026-09-07) : migration `20260904191500_add_admin_mfa` appliquée en production par `prisma migrate deploy` après `[X100-OWNER-REAUTH]`. Tables MFA présentes. Aucun compte n'a été enrôlé ; `User.mfaEnabled` reste `false`. T006 n'est pas commencée.

## Sauvegarde obligatoire avant migration

Avant toute application sur un environnement partagé :

1. Prendre une sauvegarde PostgreSQL complète (dump logique custom, voir `DEPLOYMENT.md`).
2. Vérifier que la restauration a été testée récemment **hors** `clevones_prod`.
3. Appliquer la migration uniquement après cette sauvegarde et une décision humaine (T005).
4. Ne pas exécuter la migration depuis ce dépôt vers la production dans le cadre de T004.

Preuve T004 : dump `20260907T020712Z`, checksum SHA-256 consigné dans `DEPLOYMENT.md`, restauration temporaire puis suppression de la seule base temporaire. `clevones_prod` n'a pas été écrasée.

Planification future : `docs/BACKUPS.md` (T011). Les dumps T004/T005 restent protégés. Le timer systemd n’est pas activé par T011.

## Tests

Tests unitaires (base mémoire, sans PostgreSQL) :

```bash
npm test
```

Tests PostgreSQL de concurrence, **uniquement** contre `TEST_DATABASE_URL` ou `MFA_TEST_DATABASE_URL` :

```bash
npm run test:mfa:postgres
```

Le runner refuse toute URL absente, distante, ou dont le nom de base ne ressemble pas à un environnement temporaire. Il n'utilise jamais `DATABASE_URL`.

Preuve T002 : les tests de concurrence ont été exécutés sur un PostgreSQL 16 éphémère local (`postgres:16-alpine`, base `t002mfa`, écoute loopback). T003 a constaté que l'image Docker `postgres:16-alpine` est toujours présente (aucun pull), mais que Docker rootless n'expose plus les ports du conteneur vers l'hôte. Les tests PostgreSQL n'ont donc pas été rejoués ici ; la preuve T002 reste valable. Relancer `npm run test:mfa:postgres` dès qu'une `TEST_DATABASE_URL` loopback éphémère est joignable.

## Comportement fail-closed

- Production : absence ou format invalide de `MFA_ENCRYPTION_KEY` → refus au démarrage Node (`instrumentation.ts`).
- JWT challenge : algorithme, `typ`, issuer, audience, `purpose`, `sub`, `jti`, `iat`, `exp` et durée maximale de cinq minutes contrôlés. Échec → pas de challenge.
- Challenge consommé / révoqué / expiré / saturé → pas de session.
- Compte non admin, non `ACTIVE`, ou MFA pending/incohérente → erreur générique.
- `keyVersion` autre que `1` → refus de chiffrement et de déchiffrement.

## Cookies

Cookie `admin_mfa_challenge` :

- HttpOnly
- SameSite=Strict
- Secure en production
- `path=/admin`
- durée alignée sur le TTL restant (max. cinq minutes)

La suppression réécrit le cookie avec les **mêmes** attributs et `maxAge=0`.

## Rotation future de clé

Aujourd'hui seule `keyVersion = 1` est acceptée. Une rotation exigera :

1. une nouvelle clé et un champ de version supplémentaire ;
2. un outil de re-chiffrement hors ligne, hors dépôt public ;
3. une fenêtre de maintenance et un test de restauration.

Jusqu'à cet outil, changer `MFA_ENCRYPTION_KEY` rend illisibles les secrets TOTP existants. Prévoir un ré-enrôlement contrôlé plutôt qu'une rotation improvisée.

## Limites et risques résiduels

- Rate limit en mémoire (processus) en complément du rate limit persistant PostgreSQL : un redémarrage multi-instance s'appuie sur la table `MfaRateLimit`.
- Les codes de récupération et la clé manuelle transitent une fois vers le navigateur du `SUPER_ADMIN` pendant l'enrôlement. Ils ne sont pas journalisés.
- `lib/auth/mfa-memory-db.ts` est un helper de test. Il est interdit en production et refuse de s'importer si `NODE_ENV=production`.
- **P2 — `AuditLog.ipAddress`** : le champ existant continue d'enregistrer l'adresse IP des événements d'audit (connexion, MFA, logout). Accès : lecture réservée aux opérateurs déjà habilités sur la base ou une console d'audit future. Politique de rétention à définir (purge ou anonymisation après une durée limitée). Ce n'est pas un secret MFA, mais une donnée personnelle à minimiser.
- Monitoring des échecs login/MFA (comptage `AuditLog.action` seulement) : `docs/MONITORING.md` (T012). Aucune alerte cloud n'est créée par ce dépôt.
- **P2 — `deepmerge-ts` via Prisma** : `npm audit --omit=dev` signale encore GHSA-ggr8-5vv4-36mx (`deepmerge-ts < 8`). Le paquet est présent via `@prisma/client` → `@prisma/config`, mais l'exploitation exige un graphe d'objets récursif fourni à la fusion de configuration Prisma (CLI / generate), pas une requête HTTP. Aucun correctif compatible n'existe dans Prisma 6.19.3 : `deepmerge-ts@8` est une majeure, et `npm audit fix --force` proposerait un **downgrade** cassant vers `prisma@6.12.0`. Mesure : ne pas exécuter Prisma CLI sur une config non fiable ; attendre un Prisma 6 qui pince `deepmerge-ts@8`. Next.js a été patché en 15.5.25 ; `nanoid`, `postcss` et `sharp` sont forcés en versions corrigées (3.3.18, 8.5.28, 0.35.4).

## Procédure de désactivation d'urgence

La voie nominale est `/admin/security/mfa` : mot de passe **et** TOTP ou recovery du compte concerné.

Une désactivation hors application (perte totale des facteurs) n'est **pas** documentée ici sous forme de commande. Elle nécessiterait un accès opérateur déjà autorisé, une sauvegarde préalable, et un runbook hors dépôt. Après une telle opération : révoquer les sessions, tourner `AUTH_SECRET` si un cookie a pu fuir, et ré-enrôler le `SUPER_ADMIN` dès que possible.

Ne pas coller de `UPDATE` SQL dans des tickets ou des transcripts.
