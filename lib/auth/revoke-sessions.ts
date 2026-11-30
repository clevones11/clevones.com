import type { Prisma, PrismaClient } from "@prisma/client";

/**
 * Invalidate every session of an account. To call on password change,
 * account disabling, MFA reset and "sign out of all devices".
 */
export async function revokeAllSessions(
  client: PrismaClient | Prisma.TransactionClient,
  userId: string,
): Promise<void> {
  await client.user.update({
    where: { id: userId },
    data: { sessionVersion: { increment: 1 } },
  });
}
