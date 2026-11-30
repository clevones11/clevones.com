import "server-only";

import { randomUUID } from "node:crypto";

import type { PrismaClient } from "@prisma/client";

import { prisma } from "@/lib/db/prisma";
import type { BucketState, RateLimitStore } from "@/lib/security/rate-limit";

type Client = Pick<PrismaClient, "$queryRaw" | "rateLimitBucket">;

/**
 * PostgreSQL store. `hit` is one atomic upsert: concurrent requests, from
 * any process, never lose a count.
 */
export function createPrismaRateLimitStore(client: Client = prisma): RateLimitStore {
  return {
    async hit(scope, keyHash, windowMs, now) {
      const end = new Date(now.getTime() + windowMs);
      const rows = await client.$queryRaw<BucketState[]>`
        INSERT INTO "RateLimitBucket" AS b
          ("id", "scope", "keyHash", "count", "windowEndsAt", "updatedAt")
        VALUES (${randomUUID()}, ${scope}, ${keyHash}, 1, ${end}, ${now})
        ON CONFLICT ("scope", "keyHash") DO UPDATE SET
          "count" = CASE WHEN b."windowEndsAt" <= ${now} THEN 1 ELSE b."count" + 1 END,
          "windowEndsAt" = CASE WHEN b."windowEndsAt" <= ${now} THEN ${end} ELSE b."windowEndsAt" END,
          "updatedAt" = ${now}
        RETURNING "count", "windowEndsAt", "lockedUntil", "lockLevel"`;
      return rows[0]!;
    },
    async peek(scope, keyHash) {
      return client.rateLimitBucket.findUnique({
        where: { scope_keyHash: { scope, keyHash } },
        select: { count: true, windowEndsAt: true, lockedUntil: true, lockLevel: true },
      });
    },
    async reset(scope, keyHash) {
      await client.rateLimitBucket.deleteMany({ where: { scope, keyHash } });
    },
    async lock(scope, keyHash, lockedUntil, lockLevel) {
      await client.rateLimitBucket.updateMany({
        where: { scope, keyHash },
        data: { count: 0, lockedUntil, lockLevel },
      });
    },
  };
}

export const rateLimitStore = createPrismaRateLimitStore();
