-- T086 — additive only: no DROP, no rename, no type change.
-- CI / local ephemeral databases only; production is migrated by the owner
-- (backup first, see docs/security/PRODUCTION-HARDENING.md).

-- MFA challenges are reused for forced admin enrollment and portal login.
-- Existing rows keep their meaning: admin login after the password step.
ALTER TABLE "MfaChallenge" ADD COLUMN "purpose" TEXT NOT NULL DEFAULT 'admin-login';
