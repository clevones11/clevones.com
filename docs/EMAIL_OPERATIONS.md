# Notifications e-mail

- `EMAIL_PROVIDER` : `console` (défaut, n'envoie rien), `resend`, `brevo`. Appels HTTPS directs, sans dépendance (`lib/email/http-providers.ts`).
- `EMAIL_API_KEY`, `EMAIL_FROM`, `CONTACT_NOTIFICATION_TO` : hors Git. Clé ou expéditeur absents : fournisseur `unconfigured`, qui échoue explicitement.
- `sendEmail` : trois tentatives, 5 s chacune ; journal en mémoire borné, sans adresse ni sujet.
- Contact : la demande est enregistrée (`ContactSubmission`) avant l'e-mail (`lib/contact/submit.ts`).
- Mise en service : `docs/security/PRODUCTION-HARDENING.md` § 15.
