-- T105: an account created by an administrator must change its password at
-- first sign-in. Additive: existing accounts keep false.
ALTER TABLE "User" ADD COLUMN "passwordChangeRequired" BOOLEAN NOT NULL DEFAULT false;
