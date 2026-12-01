-- T093 — additive only: no DROP, no rename, no type change.
-- Production is migrated by the owner (backup first).

CREATE TYPE "ContactSubmissionStatus" AS ENUM ('NEW', 'IN_PROGRESS', 'CLOSED');

CREATE TABLE "ContactSubmission" (
    "id" TEXT NOT NULL,
    "intent" TEXT NOT NULL,
    "locale" TEXT NOT NULL,
    "organizationName" TEXT NOT NULL,
    "contactPerson" TEXT NOT NULL,
    "professionalEmail" TEXT NOT NULL,
    "phone" TEXT,
    "details" JSONB NOT NULL,
    "status" "ContactSubmissionStatus" NOT NULL DEFAULT 'NEW',
    "ipHash" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ContactSubmission_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "ContactSubmission_status_createdAt_idx" ON "ContactSubmission"("status", "createdAt");

CREATE INDEX "ContactSubmission_intent_createdAt_idx" ON "ContactSubmission"("intent", "createdAt");

CREATE INDEX "ContactSubmission_createdAt_idx" ON "ContactSubmission"("createdAt");
