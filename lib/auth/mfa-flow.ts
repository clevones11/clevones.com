import "server-only";

import { cookies } from "next/headers";

import {
  ADMIN_MFA_ENROLL_COOKIE,
  authCookieName,
  PORTAL_MFA_CHALLENGE_COOKIE,
  readAuthCookie,
  STAFF_MFA_CHALLENGE_COOKIE,
  STAFF_MFA_ENROLL_COOKIE,
  secureCookieBase,
} from "@/lib/auth/cookie-names";
import { createMfaChallengeRecord, type MfaChallengePurpose } from "@/lib/auth/mfa-challenge-store";
import {
  ADMIN_ENROLL_TOKEN,
  createMfaChallengeToken,
  PORTAL_LOGIN_TOKEN,
  verifyMfaChallengeToken,
  WORKSPACE_ENROLL_TOKEN,
  WORKSPACE_LOGIN_TOKEN,
  type MfaChallengeTokenOptions,
} from "@/lib/auth/mfa-challenge-token";
import { findUsableMfaChallenge } from "@/lib/auth/mfa-consume";
import { prisma } from "@/lib/db/prisma";

/**
 * Single-use second steps backed by `MfaChallenge`: the signed cookie names
 * the row, the row decides (purpose, expiry, failures, consumption).
 */
export type MfaFlow = {
  cookie: string;
  purpose: MfaChallengePurpose;
  token: MfaChallengeTokenOptions;
};

export const ADMIN_ENROLL_FLOW: MfaFlow = {
  cookie: ADMIN_MFA_ENROLL_COOKIE,
  purpose: "admin-enroll",
  token: ADMIN_ENROLL_TOKEN,
};

export const PORTAL_LOGIN_FLOW: MfaFlow = {
  cookie: PORTAL_MFA_CHALLENGE_COOKIE,
  purpose: "portal-login",
  token: PORTAL_LOGIN_TOKEN,
};

export const WORKSPACE_LOGIN_FLOW: MfaFlow = {
  cookie: STAFF_MFA_CHALLENGE_COOKIE,
  purpose: "workspace-login",
  token: WORKSPACE_LOGIN_TOKEN,
};

export const WORKSPACE_ENROLL_FLOW: MfaFlow = {
  cookie: STAFF_MFA_ENROLL_COOKIE,
  purpose: "workspace-enroll",
  token: WORKSPACE_ENROLL_TOKEN,
};

export async function issueMfaFlow(flow: MfaFlow, userId: string, callbackUrl: string) {
  const record = await createMfaChallengeRecord(prisma, {
    userId,
    callbackUrl,
    purpose: flow.purpose,
    ttlSeconds: flow.token.ttlSeconds,
  });
  const exp = Math.floor(record.expiresAt.getTime() / 1000);
  const token = await createMfaChallengeToken({ sub: userId, jti: record.id, exp }, flow.token);
  (await cookies()).set(authCookieName(flow.cookie), token, {
    ...secureCookieBase(),
    maxAge: flow.token.ttlSeconds,
  });
}

export async function readMfaFlow(flow: MfaFlow) {
  const token = readAuthCookie(await cookies(), flow.cookie);
  const claims = token ? await verifyMfaChallengeToken(token, flow.token) : null;
  if (!claims) {
    return null;
  }
  const challenge = await findUsableMfaChallenge(prisma, {
    id: claims.jti,
    userId: claims.sub,
    purpose: flow.purpose,
  });
  return challenge
    ? { id: challenge.id, userId: challenge.userId, callbackUrl: challenge.callbackUrl }
    : null;
}

export async function clearMfaFlow(flow: MfaFlow) {
  (await cookies()).set(authCookieName(flow.cookie), "", { ...secureCookieBase(), maxAge: 0 });
}
