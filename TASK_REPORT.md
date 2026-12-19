# TASK_REPORT

[X100-CURSOR]

[X200-CURSOR]

## ID

T103

## Statut

EN_CONTRÔLE

## Objectif

Partager les demandes de contact avec l'équipe sans faire circuler les données personnelles en pièce jointe : libellés français sur la fiche, et version imprimable protégée comme l'export CSV, que le navigateur enregistre en PDF.

## Résultat

Implémenté et testé localement. MERGED=NO, DEPLOYED=NO.

- Fiche `/admin/contacts/[id]` : les clés techniques de `details` sont remplacées par des libellés français (`contactDetailLabels`, `contactDetailEntries`) : Besoin, Localisation, Utilisateurs estimés, Consentement confidentialité, Offre concernée, et les champs des demandes de gouvernance. Les booléens s'affichent Oui/Non. Une clé inconnue (ancienne) reste affichée telle quelle.
- Bouton « Version imprimable » sur la fiche et sur la liste filtrée, avec la case « Masquer l'e-mail et le téléphone », cochée par défaut. Ouverture dans un nouvel onglet.
- `POST /api/admin/contacts/print` renvoie une page HTML conçue pour l'impression (`@media print`, A4, une demande par bloc sans coupure). Aucun PDF n'est généré côté serveur ; aucune dépendance ajoutée.
  - En-tête CLEVONE SARL : symbole officiel, navy `#173766` et or `#d49d36`.
  - Mention « Confidentiel – usage interne – exporté par {prénom nom de l'admin} le {date UTC} », en tête et en pied de chaque page imprimée.
  - E-mail et téléphone masqués : ils ne sont même pas lus en base.
- Protections, identiques à l'export CSV :
  - session admin avec MFA ;
  - step-up de moins de 10 minutes, sinon renvoi vers la confirmation MFA ;
  - vérification same-origin ;
  - `Cache-Control: no-store` ;
  - `X-Robots-Tag` et `<meta name="robots">` à noindex ;
  - liste plafonnée à 500 demandes (413 au-delà, jamais tronquée).
- Journal d'audit : action `CONTACT_PRINTED`, avec l'auteur et la date, le nombre de demandes, la portée (fiche ou liste), les filtres et `contactsMasked`.

## Fichiers créés

- `app/api/admin/contacts/print/route.ts`, `app/admin/contacts/print-form.tsx`
- `lib/contact/print.ts`, `lib/contact/print.test.ts`
- `tests/e2e/contacts-print.spec.ts`
- `reports/tasks/T103.md`

## Fichiers modifiés

- `app/admin/contacts/page.tsx`, `app/admin/contacts/[id]/page.tsx`
- `lib/contact/labels.ts`, `lib/contact/admin.ts`, `lib/admin/audit.ts`
- `backlog.json`, `BACKLOG.md`, `reports/tasks/T101.md` (archive du rapport T101)

## Commandes

- x200:quality-gate T103, npm test, lint, tsc, playwright (contacts-print, contacts), x200:scan-secrets, git diff --check

## Tests réussis

- x200:quality-gate T103 : 8/8. Sa passe Playwright locale tourne sans base e2e, donc les tests y sont sautés : la passe complète ci-dessous a tourné avec un PostgreSQL local éphémère
- `lib/contact/print.test.ts` : 4/4 (libellés, mention, échappement HTML, coordonnées absentes une fois masquées)
- Playwright, sur build de production, bureau et mobile : 4/4. `contacts-print.spec.ts` vérifie :
  - refus sans session (401) et depuis une autre origine (403) ;
  - libellés français sur la fiche ;
  - case cochée par défaut ; e-mail et téléphone absents de la page ;
  - en-têtes no-store et noindex ;
  - une entrée d'audit par impression, avec filtres et masquage ;
  - step-up périmé : 303 vers la confirmation MFA, rien d'imprimé ni de journalisé.
- `contacts.spec.ts` (parcours existant, export CSV compris) reste vert.

## Tests échoués

- aucun

## Lint

- PASS

## Type-check

- PASS

## Build

- PASS (build de production lancé par Playwright)

## Sécurité

- SECRET_VALUES_EXPOSED=NO
- ENV_MODIFIED=NO
- PRISMA_MIGRATION=0 (l'action d'audit est une chaîne, aucun changement de schéma)
- aucune dépendance ajoutée
- données de test fictives uniquement (`example.test`, numéro `+000…`)
- MERGED=NO
- DEPLOYED=NO

## Commit

- à venir

## Pull Request

- à venir

## Preuves

- reports/tasks/T103.md

## Risques

- Un PDF enregistré depuis le navigateur reste un fichier : la mention et le masquage par défaut limitent le risque, sans empêcher un admin de le transmettre.
- Le champ libre « Besoin » peut contenir des données personnelles saisies par le demandeur ; il n'est pas masqué.

## Blocage

- aucun

## Prochaine tâche prête

- aucune automatique
