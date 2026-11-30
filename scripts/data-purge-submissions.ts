/**
 * Purge of contact-form traces older than N months (decision S4).
 *
 *   npm run data:purge-submissions -- --older-than=24 --dry-run   # count only (default)
 *   npm run data:purge-submissions -- --older-than=24 --apply     # delete
 *
 * Manual only: never scheduled. Take a database backup before --apply.
 * Prints counts only, never row contents.
 */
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
  const where = {
    path: CONTACT_SUBMISSION_PATH,
    name: { in: [...CONTACT_SUBMISSION_EVENTS] },
    createdAt: { lt: cutoff },
  };

  const count = await prisma.analyticsEvent.count({ where });
  if (!args.apply) {
    console.log(`DRY_RUN cutoff=${cutoff.toISOString()} matching=${count}`);
    return;
  }
  const deleted = await prisma.analyticsEvent.deleteMany({ where });
  console.log(`PURGED cutoff=${cutoff.toISOString()} deleted=${deleted.count}`);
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
