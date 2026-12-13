import { SignJWT, jwtVerify } from "jose";

import { secureCookieBase } from "@/lib/auth/cookie-names";
import { getAdminSessionTtlSeconds } from "@/lib/auth/session-cookie";

/**
 * Workspace session: own cookie name, issuer and audience, so a console or
 * portal token is never accepted here, nor this one there. The role is not in
 * the token: it is read from the database on every request.
 */
export const STAFF_SESSION_COOKIE = "staff_session";
/** Longer than the console: a report is written on a phone, in the field. */
export const STAFF_SESSION_IDLE_SECONDS = 2 * 60 * 60;
export const STAFF_SESSION_RENEW_SECONDS = 60;

const ISSUER = "clevones-workspace";
const AUDIENCE = "clevones-workspace";

export type StaffSessionClaims = {
  sub: string;
  /** Seconds since epoch of the last verified second factor. */
  mfaAt: number;
  /** Session version at issue time. */
  sv: number;
  authAt: number;
  lastSeenAt: number;
};

export function getStaffSessionCookieOptions() {
  return { ...secureCookieBase(), maxAge: getAdminSessionTtlSeconds() };
}

function getSecret(): Uint8Array | null {
  const secret = process.env.AUTH_SECRET;
  return secret && secret.length >= 32 ? new TextEncoder().encode(secret) : null;
}

export async function createStaffSessionToken(claims: StaffSessionClaims): Promise<string> {
  const secret = getSecret();
  if (!secret) {
    throw new Error("AUTH_SECRET must be set to create a workspace session token.");
  }
  return new SignJWT({ mfa_at: claims.mfaAt, sv: claims.sv, auth_at: claims.authAt, act: claims.lastSeenAt })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setSubject(claims.sub)
    .setIssuedAt()
    .setExpirationTime(claims.authAt + getAdminSessionTtlSeconds())
    .setIssuer(ISSUER)
    .setAudience(AUDIENCE)
    .sign(secret);
}

export async function verifyStaffSessionToken(token: string): Promise<StaffSessionClaims | null> {
  const secret = getSecret();
  if (!secret) {
    return null;
  }
  try {
    const { payload } = await jwtVerify(token, secret, {
      issuer: ISSUER,
      audience: AUDIENCE,
      algorithms: ["HS256"],
      requiredClaims: ["sub", "exp"],
    });
    const { sub, mfa_at: mfaAt, sv, auth_at: authAt, act } = payload;
    if (!sub || ![mfaAt, sv, authAt, act].every(Number.isInteger)) {
      return null;
    }
    const now = Math.floor(Date.now() / 1000);
    const claims = { sub, mfaAt, sv, authAt, lastSeenAt: act } as StaffSessionClaims;
    return now - claims.authAt >= getAdminSessionTtlSeconds() || now - claims.lastSeenAt >= STAFF_SESSION_IDLE_SECONDS
      ? null
      : claims;
  } catch {
    return null;
  }
}
