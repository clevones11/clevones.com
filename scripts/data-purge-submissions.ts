/**
 * Purge of contact requests older than N months (decision S4, default 24).
 *
 *   npm run data:purge-submissions -- --older-than=24 --dry-run   # count only (default)
 *   npm run data:purge-submissions -- --older-than=24 --apply     # delete
 *
 * Manual only: never scheduled. Take a database backup before --apply.
 * Prints counts only, never row contents.
 */
import { auditActions, writeAuditLog } from "@/lib/admin/audit";
import { prisma } from "@/lib/db/prisma";
import {
  CONTACT_SUBMISSION_EVENTS,
  CONTACT_SUBMISSION_PATH,
  PurgeArgsError,
  parsePurgeArgs,
  retentionCutoff,
} from "@/lib/security/data-retention";

async function main() {
  const args = parsePurgeArgs(process.argv.slice(2));
  const cutoff = retentionCutoff(new Date(), args.olderThanMonths);
  const submissions = { createdAt: { lt: cutoff } };
  const analytics = {
    path: CONTACT_SUBMISSION_PATH,
    name: { in: [...CONTACT_SUBMISSION_EVENTS] },
    createdAt: { lt: cutoff },
  };

  if (!args.apply) {
    const [rows, open, events] = await Promise.all([
      prisma.contactSubmission.count({ where: submissions }),
      prisma.contactSubmission.count({ where: { ...submissions, status: { not: "CLOSED" } } }),
      prisma.analyticsEvent.count({ where: analytics }),
    ]);
    console.log(
      `DRY_RUN cutoff=${cutoff.toISOString()} submissions=${rows} notClosed=${open} analytics=${events}`,
    );
    return;
  }

  const [rows, events] = await prisma.$transaction(async (tx) => {
    const deletedRows = await tx.contactSubmission.deleteMany({ where: submissions });
    const deletedEvents = await tx.analyticsEvent.deleteMany({ where: analytics });
    await writeAuditLog(
      {
        action: auditActions.CONTACT_PURGED,
        entityType: "ContactSubmission",
        metadata: { count: deletedRows.count, cutoff: cutoff.toISOString() },
      },
      tx,
    );
    return [deletedRows.count, deletedEvents.count];
  });
  console.log(`PURGED cutoff=${cutoff.toISOString()} submissions=${rows} analytics=${events}`);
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
