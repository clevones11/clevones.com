/**
 * Purge of activity reports whose period ended more than N months ago.
 * The retention period is the owner's decision: N has no default value.
 *
 *   npm run data:purge-reports -- --older-than=24            # dry run: count only (default)
 *   npm run data:purge-reports -- --older-than=24 --apply    # delete
 *
 * Manual only: never scheduled. Take a database backup before --apply.
 * Figures and comments are deleted with their report. Prints counts only.
 */
import { auditActions, writeAuditLog } from "@/lib/admin/audit";
import { prisma } from "@/lib/db/prisma";
import { PurgeArgsError, parsePurgeArgs, retentionCutoff } from "@/lib/security/data-retention";

async function main() {
  const args = parsePurgeArgs(process.argv.slice(2), null);
  const cutoff = retentionCutoff(new Date(), args.olderThanMonths);
  const where = { endDate: { lt: cutoff } };

  if (!args.apply) {
    const [reports, notReviewed] = await Promise.all([
      prisma.activityReport.count({ where }),
      prisma.activityReport.count({ where: { ...where, status: { not: "REVIEWED" } } }),
    ]);
    console.log(`DRY_RUN cutoff=${cutoff.toISOString()} reports=${reports} notReviewed=${notReviewed}`);
    return;
  }

  const count = await prisma.$transaction(async (tx) => {
    const deleted = await tx.activityReport.deleteMany({ where });
    await writeAuditLog(
      {
        action: auditActions.REPORTS_PURGED,
        entityType: "ActivityReport",
        metadata: { count: deleted.count, cutoff: cutoff.toISOString() },
      },
      tx,
    );
    return deleted.count;
  });
  console.log(`PURGED cutoff=${cutoff.toISOString()} reports=${count}`);
}

main()
  .catch((error) => {
    if (error instanceof PurgeArgsError) {
      console.error(error.message);
      process.exitCode = 2;
      return;
    }
    console.error("PURGE_FAILED");
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
