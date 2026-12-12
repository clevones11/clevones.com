import "server-only";

import { SignJWT, jwtVerify, type JWTPayload } from "jose";

import { MFA_CHALLENGE_TTL_SECONDS, MFA_ENROLLMENT_TTL_SECONDS } from "@/lib/auth/mfa-config";

export const MFA_CHALLENGE_AUDIENCE = "clevones-admin-mfa";
export const MFA_CHALLENGE_ISSUER = "clevones-admin-mfa";
export const MFA_CHALLENGE_PURPOSE = "admin_mfa_challenge";

/** Forced enrollment of an admin without MFA (password already verified). */
export const ADMIN_ENROLL_TOKEN = {
  purpose: "admin_mfa_enroll",
  audience: MFA_CHALLENGE_AUDIENCE,
  ttlSeconds: MFA_ENROLLMENT_TTL_SECONDS,
} as const;
/** Portal second step, after the portal password. */
export const PORTAL_LOGIN_TOKEN = {
  purpose: "portal_mfa_challenge",
  audience: "clevones-portal-mfa",
  ttlSeconds: MFA_CHALLENGE_TTL_SECONDS,
} as const;

/** Team workspace: second step, and forced enrollment at the first login. */
export const WORKSPACE_LOGIN_TOKEN = {
  purpose: "workspace_mfa_challenge",
  audience: "clevones-workspace-mfa",
  ttlSeconds: MFA_CHALLENGE_TTL_SECONDS,
} as const;
export const WORKSPACE_ENROLL_TOKEN = {
  purpose: "workspace_mfa_enroll",
  audience: "clevones-workspace-mfa",
  ttlSeconds: MFA_ENROLLMENT_TTL_SECONDS,
} as const;

export type MfaChallengeTokenOptions = {
  purpose: string;
  audience: string;
  ttlSeconds: number;
};

const ADMIN_LOGIN_TOKEN: MfaChallengeTokenOptions = {
  purpose: MFA_CHALLENGE_PURPOSE,
  audience: MFA_CHALLENGE_AUDIENCE,
  ttlSeconds: MFA_CHALLENGE_TTL_SECONDS,
};

export type MfaChallengeTokenClaims = {
  sub: string;
  jti: string;
  iat: number;
  exp: number;
};

function getAuthSecretNullable(): Uint8Array | null {
  const secret = process.env.AUTH_SECRET;
  if (!secret || secret.length < 32) {
    return null;
  }

  return new TextEncoder().encode(secret);
}

function toChallengeTokenClaims(
  payload: JWTPayload,
  options: MfaChallengeTokenOptions,
): MfaChallengeTokenClaims | null {
  if (
    payload.purpose !== options.purpose ||
    typeof payload.sub !== "string" ||
    payload.sub.length === 0 ||
    typeof payload.jti !== "string" ||
    payload.jti.length === 0 ||
    typeof payload.iat !== "number" ||
    typeof payload.exp !== "number" ||
    !Number.isFinite(payload.iat) ||
    !Number.isFinite(payload.exp)
  ) {
    return null;
  }

  if (payload.exp - payload.iat > options.ttlSeconds || payload.exp <= payload.iat) {
    return null;
  }

  return {
    sub: payload.sub,
    jti: payload.jti,
    iat: payload.iat,
    exp: payload.exp,
  };
}

export async function createMfaChallengeToken(claims: {
  sub: string;
  jti: string;
  iat?: number;
  exp?: number;
}, options: MfaChallengeTokenOptions = ADMIN_LOGIN_TOKEN): Promise<string> {
  const secret = getAuthSecretNullable();
  if (!secret) {
    throw new Error("AUTH_SECRET must be set to create an MFA challenge token.");
  }

  const iat = claims.iat ?? Math.floor(Date.now() / 1000);
  const exp = claims.exp ?? iat + options.ttlSeconds;

  return new SignJWT({
    purpose: options.purpose,
  })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setSubject(claims.sub)
    .setJti(claims.jti)
    .setIssuedAt(iat)
    .setIssuer(MFA_CHALLENGE_ISSUER)
    .setAudience(options.audience)
    .setExpirationTime(exp)
    .sign(secret);
}

export async function verifyMfaChallengeToken(
  token: string,
  options: MfaChallengeTokenOptions = ADMIN_LOGIN_TOKEN,
): Promise<MfaChallengeTokenClaims | null> {
  try {
    const secret = getAuthSecretNullable();
    if (!secret) {
      return null;
    }

    const { payload, protectedHeader } = await jwtVerify(token, secret, {
      issuer: MFA_CHALLENGE_ISSUER,
      audience: options.audience,
      algorithms: ["HS256"],
      maxTokenAge: `${options.ttlSeconds}s`,
      clockTolerance: 5,
      requiredClaims: ["sub", "jti", "iat", "exp", "iss", "aud"],
    });

    if (protectedHeader.alg !== "HS256" || protectedHeader.typ !== "JWT") {
      return null;
    }

    return toChallengeTokenClaims(payload, options);
  } catch {
    return null;
  }
}
