-- T097 — Team workspace, phase 1. Additive only: no DROP, no rename, no type
-- change. Production is migrated by the owner (backup first).

-- CreateEnum
CREATE TYPE "AccountType" AS ENUM ('EXTERNAL', 'STAFF');

-- CreateEnum
CREATE TYPE "StaffRole" AS ENUM ('STAFF_MEMBER', 'STAFF_MANAGER');

-- CreateEnum
CREATE TYPE "ReportPeriod" AS ENUM ('DAILY', 'WEEKLY');

-- CreateEnum
CREATE TYPE "ReportStatus" AS ENUM ('DRAFT', 'SUBMITTED', 'CHANGES_REQUESTED', 'REVIEWED');

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "accountType" "AccountType" NOT NULL DEFAULT 'EXTERNAL',
ADD COLUMN     "staffRole" "StaffRole";

-- CreateTable
CREATE TABLE "ActivityReport" (
    "id" TEXT NOT NULL,
    "authorId" TEXT NOT NULL,
    "period" "ReportPeriod" NOT NULL,
    "startDate" DATE NOT NULL,
    "endDate" DATE NOT NULL,
    "activities" TEXT NOT NULL DEFAULT '',
    "results" TEXT NOT NULL DEFAULT '',
    "blockers" TEXT NOT NULL DEFAULT '',
    "nextSteps" TEXT NOT NULL DEFAULT '',
    "status" "ReportStatus" NOT NULL DEFAULT 'DRAFT',
    "submittedAt" TIMESTAMP(3),
    "reviewedAt" TIMESTAMP(3),
    "reviewedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ActivityReport_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MetricDefinition" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "labelFr" TEXT NOT NULL,
    "labelEn" TEXT NOT NULL,
    "unit" TEXT NOT NULL DEFAULT '',
    "active" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MetricDefinition_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ReportMetric" (
    "id" TEXT NOT NULL,
    "reportId" TEXT NOT NULL,
    "metricId" TEXT NOT NULL,
    "value" INTEGER NOT NULL,

    CONSTRAINT "ReportMetric_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ReportComment" (
    "id" TEXT NOT NULL,
    "reportId" TEXT NOT NULL,
    "authorId" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ReportComment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WeeklyTarget" (
    "id" TEXT NOT NULL,
    "metricId" TEXT NOT NULL,
    "weekStart" DATE NOT NULL,
    "scopeKey" TEXT NOT NULL,
    "memberId" TEXT,
    "value" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WeeklyTarget_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ActivityReport_status_startDate_idx" ON "ActivityReport"("status", "startDate");

-- CreateIndex
CREATE INDEX "ActivityReport_startDate_idx" ON "ActivityReport"("startDate");

-- CreateIndex
CREATE UNIQUE INDEX "ActivityReport_authorId_period_startDate_key" ON "ActivityReport"("authorId", "period", "startDate");

-- CreateIndex
CREATE UNIQUE INDEX "MetricDefinition_code_key" ON "MetricDefinition"("code");

-- CreateIndex
CREATE INDEX "ReportMetric_metricId_idx" ON "ReportMetric"("metricId");

-- CreateIndex
CREATE UNIQUE INDEX "ReportMetric_reportId_metricId_key" ON "ReportMetric"("reportId", "metricId");

-- CreateIndex
CREATE INDEX "ReportComment_reportId_createdAt_idx" ON "ReportComment"("reportId", "createdAt");

-- CreateIndex
CREATE INDEX "WeeklyTarget_weekStart_idx" ON "WeeklyTarget"("weekStart");

-- CreateIndex
CREATE UNIQUE INDEX "WeeklyTarget_metricId_weekStart_scopeKey_key" ON "WeeklyTarget"("metricId", "weekStart", "scopeKey");

-- AddForeignKey
ALTER TABLE "ActivityReport" ADD CONSTRAINT "ActivityReport_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ActivityReport" ADD CONSTRAINT "ActivityReport_reviewedById_fkey" FOREIGN KEY ("reviewedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReportMetric" ADD CONSTRAINT "ReportMetric_reportId_fkey" FOREIGN KEY ("reportId") REFERENCES "ActivityReport"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReportMetric" ADD CONSTRAINT "ReportMetric_metricId_fkey" FOREIGN KEY ("metricId") REFERENCES "MetricDefinition"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReportComment" ADD CONSTRAINT "ReportComment_reportId_fkey" FOREIGN KEY ("reportId") REFERENCES "ActivityReport"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReportComment" ADD CONSTRAINT "ReportComment_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WeeklyTarget" ADD CONSTRAINT "WeeklyTarget_metricId_fkey" FOREIGN KEY ("metricId") REFERENCES "MetricDefinition"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WeeklyTarget" ADD CONSTRAINT "WeeklyTarget_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Existing administrators are CLEVONE staff. No workspace role is granted:
-- reading reports always needs an explicit STAFF_MANAGER assignment.
UPDATE "User" SET "accountType" = 'STAFF' WHERE "role" IN ('SUPER_ADMIN', 'ADMIN');

-- A client account can never hold a team role, whatever the application does.
ALTER TABLE "User" ADD CONSTRAINT "User_staffRole_requires_staff"
  CHECK ("staffRole" IS NULL OR "accountType" = 'STAFF');

-- Initial catalogue, from the commercial plan. Managed by the direction afterwards.
INSERT INTO "MetricDefinition" ("id", "code", "labelFr", "labelEn", "unit", "sortOrder") VALUES
  ('metric_prospects_contacted', 'prospects_contacted', 'Prospects contactés', 'Prospects contacted', '', 10),
  ('metric_meetings_obtained', 'meetings_obtained', 'Rendez-vous obtenus', 'Meetings obtained', '', 20),
  ('metric_quotes_sent', 'quotes_sent', 'Devis envoyés', 'Quotes sent', '', 30),
  ('metric_diagnostics_accepted', 'diagnostics_accepted', 'Diagnostics acceptés', 'Diagnostics accepted', '', 40),
  ('metric_posts_published', 'posts_published', 'Posts publiés', 'Posts published', '', 50),
  ('metric_dev_tasks_completed', 'dev_tasks_completed', 'Tâches de développement terminées', 'Development tasks completed', '', 60);
