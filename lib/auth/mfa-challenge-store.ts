import "server-only";

import type { MfaDbClient } from "@/lib/auth/mfa-consume";
import { MFA_CHALLENGE_TTL_SECONDS } from "@/lib/auth/mfa-config";
import { safeAdminCallbackUrl, safePortalCallbackUrl } from "@/lib/auth/routes";

export type MfaChallengePurpose = "admin-login" | "admin-enroll" | "portal-login";

export async function createMfaChallengeRecord(
  client: MfaDbClient,
  params: {
    userId: string;
    callbackUrl: string;
    purpose?: MfaChallengePurpose;
    ttlSeconds?: number;
  },
  now = new Date(),
) {
  const expiresAt = new Date(now.getTime() + (params.ttlSeconds ?? MFA_CHALLENGE_TTL_SECONDS) * 1000);
  const purpose = params.purpose ?? "admin-login";
  const callbackUrl =
    purpose === "portal-login"
      ? safePortalCallbackUrl(params.callbackUrl)
      : safeAdminCallbackUrl(params.callbackUrl);

  const create = async (tx: MfaDbClient) => {
    await tx.mfaChallenge.updateMany({
      where: {
        userId: params.userId,
        consumedAt: null,
        revokedAt: null,
      },
      data: { revokedAt: now },
    });

    return tx.mfaChallenge.create({
      data: {
        userId: params.userId,
        purpose,
        callbackUrl,
        failureCount: 0,
        expiresAt,
      },
    });
  };

  if ("$transaction" in client) {
    return client.$transaction((tx) => create(tx));
  }

  return create(client);
}
