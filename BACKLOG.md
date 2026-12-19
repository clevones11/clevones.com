# Backlog — Clevones.com

Vue générée depuis `backlog.json`. Ne pas éditer à la main.

- Schéma : 2.0.0
- Registre : 199
- Mode : single-executor
- Mis à jour : 2026-12-19

## Compteurs

- EN_COURS : 0
- EN_CONTRÔLE : 1
- PRÊTE : 0
- BLOQUÉE : 0
- ÉCHOUÉE : 0
- À_FAIRE : 7
- TERMINÉE : 62
- ANNULÉE : 0

## Tâches

| ID | Priorité | État | Titre | Humain |
|---|---|---|---|---|
| T001 | P0 | TERMINÉE | Corrections MFA administrateur | non |
| T002 | P0 | TERMINÉE | Tests transactionnels PostgreSQL MFA | non |
| T003 | P0 | TERMINÉE | Revue MFA | non |
| T004 | P0 | TERMINÉE | Sauvegarde PostgreSQL et rollback | oui |
| T005 | P0 | TERMINÉE | Déploiement MFA contrôlé | oui |
| T006 | P0 | TERMINÉE | Enrôlement SUPER_ADMIN | oui |
| T007 | P0 | TERMINÉE | Installation du système d'orchestration X100 | non |
| T008 | P0 | TERMINÉE | Validation réelle de la première CI/PR | non |
| T009 | P1 | TERMINÉE | Playwright et preuves visuelles | non |
| T010 | P1 | TERMINÉE | Centralisation des secrets | oui |
| T011 | P1 | TERMINÉE | Sauvegardes automatiques | oui |
| T012 | P2 | TERMINÉE | Monitoring et alertes | non |
| T013 | P1 | TERMINÉE | Audit rôles et permissions | non |
| T014 | P2 | TERMINÉE | Audit CMS et documents | non |
| T015 | P2 | TERMINÉE | Analytics et paiements | non |
| T016 | P0 | TERMINÉE | Corrections des dépendances high | non |
| T017 | P1 | TERMINÉE | Migration gouvernance X100 → X200 | non |
| T018 | P1 | TERMINÉE | Mise en service timer backup PostgreSQL production | oui |
| T019 | P1 | TERMINÉE | CMS interne sécurisé | non |
| T020 | P1 | TERMINÉE | Documents privés et portail sécurisé | non |
| T021 | P1 | TERMINÉE | Workflow documents et permissions | non |
| T022 | P2 | TERMINÉE | Analytics first-party | non |
| T023 | P2 | TERMINÉE | Notifications email opérationnelles | non |
| T024 | P2 | TERMINÉE | Paiements abstraction + sandbox | non |
| T025 | P1 | TERMINÉE | E2E sécurité/responsive nouvelles fonctions | non |
| T026 | P0 | TERMINÉE | Déploiement/migrations production | oui |
| T027 | P1 | TERMINÉE | Gateway paiements — chaîne commande/facture | non |
| T028 | P1 | TERMINÉE | Gateway paiements — preuves et rapprochement | non |
| T029 | P1 | TERMINÉE | Gateway paiements — surfaces admin/client | non |
| T030 | P1 | TERMINÉE | Gateway sandbox — événements CLEVONE persistés + reconcile HTTP | non |
| T031 | P1 | TERMINÉE | Gateway sandbox — résolution HUMAN_REVIEW + activation VERIFIED | non |
| T032 | P2 | TERMINÉE | E2E Playwright — gateway paiements sandbox | non |
| T033 | P1 | TERMINÉE | Authentification portail USER | non |
| T034 | P1 | TERMINÉE | Gestion utilisateurs et grants documents | non |
| T035 | P2 | TERMINÉE | Resynchroniser inventaires docs avec l’état réel | non |
| T036 | P2 | TERMINÉE | Déconnexion portail USER | non |
| T037 | P2 | TERMINÉE | E2E users + DocumentGrant portail | non |
| T038 | P2 | TERMINÉE | Endpoint santé applicatif /health | non |
| T039 | P2 | TERMINÉE | Resynchroniser PROJECT_CONTEXT et inventaires post-T038 | non |
| T040 | P2 | TERMINÉE | Émettre .x200/PRODUCT_COMPLETE.json (niveau dépôt) | non |
| T041 | P0 | TERMINÉE | Final pre-merge payment security hardening | non |
| T042 | P0 | TERMINÉE | X200 Control Center — observabilité et supervision | non |
| T043 | P1 | TERMINÉE | Pont télémétrie Fedora AUTOPILOT → /admin/x200 | non |
| T044 | P1 | TERMINÉE | Resync docs reprise + PRODUCT_COMPLETE valide post-T041–T043 | non |
| T045 | P0 | TERMINÉE | Interactive X200 Control Center — safe operations | non |
| T046 | P0 | TERMINÉE | X200 Human Action Center — approvals, release, deploy and recovery | non |
| T047 | P0 | TERMINÉE | X200 Operational Mirror + Universal Action Console | non |
| T084 | P1 | TERMINÉE | Refonte site public : identité légale, doctrine, parcours produit, menu, logo officiel | non |
| T085 | P2 | À_FAIRE | Migration Prisma 7 | oui |
| T086 | P1 | TERMINÉE | Sécurité renforcée (défense en profondeur) et conception du Workspace | non |
| T087 | P2 | À_FAIRE | W-1 Workspace : modèle de données et isolation | oui |
| T088 | P2 | À_FAIRE | W-2 Workspace : invitation et auto-inscription | oui |
| T089 | P2 | À_FAIRE | W-3 Workspace : espace clients et partenaires | oui |
| T090 | P2 | À_FAIRE | W-4 Workspace : espace équipe et RBAC | oui |
| T091 | P2 | À_FAIRE | W-5 Workspace : premier module CLEVONE DMS | oui |
| T092 | P2 | À_FAIRE | startup-checks : refuser ou signaler CSP_REPORT_ONLY en production | oui |
| T093 | P0 | TERMINÉE | Contact : aucune demande perdue | non |
| T094 | P0 | TERMINÉE | Nouveau serveur de production : guide et scripts d’installation sécurisée | non |
| T095 | P0 | TERMINÉE | Variante AWS du guide d'installation du serveur (GCP conservé) | non |
| T096 | P1 | TERMINÉE | Trois expertises, une promesse de sécurité : sites web, applications web sur mesure, cybersécurité | non |
| T097 | P1 | TERMINÉE | Workspace phase 1 : espace Équipe et rapports d'activité | non |
| T098 | P1 | TERMINÉE | Autopilot : texte GitHub traité comme donnée, plus de --force, secrets et main hors d'atteinte | non |
| T099 | P1 | TERMINÉE | Scripts ops/bootstrap : trois défauts constatés à l'installation AWS (Ubuntu 24.04) | non |
| T100 | P1 | TERMINÉE | 50-nginx.sh : contrôles sur le Nginx local par --resolve, relançable après Certbot | non |
| T101 | P1 | TERMINÉE | Sites externes centralisés : plus de liens vers les sites de l'écosystème hors ligne | non |
| T103 | P1 | TERMINÉE | Demandes de contact : libellés français et version imprimable protégée | non |
| T104 | P1 | TERMINÉE | Procédure d'ouverture de workspace.clevones.com sur le serveur AWS | non |
| T105 | P0 | TERMINÉE | Changement de mot de passe obligatoire à la première connexion des comptes créés par un administrateur | non |
| T106 | P0 | TERMINÉE | Réinitialisation de la MFA et du mot de passe d'un compte STAFF par le SUPER_ADMIN | non |
| T107 | P1 | EN_CONTRÔLE | Retrait de la console X200 Control Center de l'admin (/admin/x200) | non |
