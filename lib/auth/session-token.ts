import { SignJWT, jwtVerify, type JWTPayload } from "jose";

import { ADMIN_SESSION_IDLE_SECONDS, getAdminSessionTtlSeconds } from "@/lib/auth/session-cookie";

export type AdminSessionClaims = {
  sub: string;
  email: string;
  role: "SUPER_ADMIN" | "ADMIN";
  /** Seconds since epoch of the last verified second factor. */
  mfaAt?: number;
  /** Session version at issue time (absent on pre-T086 tokens). */
  sv?: number;
  /** Login time and last activity (seconds); default to now on creation. */
  authAt?: number;
  lastSeenAt?: number;
};

const SESSION_AUDIENCE = "clevones-admin";
const SESSION_ISSUER = "clevones-admin";

function getAuthSecretNullable(): Uint8Array | null {
  const secret = process.env.AUTH_SECRET;
  if (!secret || secret.length < 32) {
    return null;
  }

  return new TextEncoder().encode(secret);
}

function isAdminRole(role: unknown): role is AdminSessionClaims["role"] {
  return role === "SUPER_ADMIN" || role === "ADMIN";
}

function toSessionClaims(payload: JWTPayload): AdminSessionClaims | null {
  const now = Math.floor(Date.now() / 1000);
  if (
    typeof payload.auth_at !== "number" ||
    typeof payload.act !== "number" ||
    now - payload.auth_at >= getAdminSessionTtlSeconds() ||
    now - payload.act >= ADMIN_SESSION_IDLE_SECONDS
  ) {
    return null;
  }

  if (
    typeof payload.sub !== "string" ||
    payload.sub.length === 0 ||
    typeof payload.email !== "string" ||
    !isAdminRole(payload.role)
  ) {
    return null;
  }

  return {
    sub: payload.sub,
    email: payload.email,
    role: payload.role,
    ...(typeof payload.mfa_at === "number" && Number.isFinite(payload.mfa_at)
      ? { mfaAt: payload.mfa_at }
      : {}),
    ...(Number.isInteger(payload.sv) ? { sv: payload.sv as number } : {}),
    authAt: payload.auth_at as number,
    lastSeenAt: payload.act as number,
  };
}

export async function createAdminSessionToken(
  claims: AdminSessionClaims,
): Promise<string> {
  const secret = getAuthSecretNullable();
  if (!secret) {
    throw new Error(
      "AUTH_SECRET must be set to create an admin session token.",
    );
  }
  const now = Math.floor(Date.now() / 1000);
  const authAt = claims.authAt ?? now;

  return new SignJWT({
    email: claims.email,
    role: claims.role,
    ...(claims.mfaAt === undefined ? {} : { mfa_at: claims.mfaAt }),
    ...(claims.sv === undefined ? {} : { sv: claims.sv }),
    auth_at: authAt,
    act: claims.lastSeenAt ?? now,
  })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setSubject(claims.sub)
    .setIssuedAt()
    .setExpirationTime(authAt + getAdminSessionTtlSeconds())
    .setIssuer(SESSION_ISSUER)
    .setAudience(SESSION_AUDIENCE)
    .sign(secret);
}

export async function verifyAdminSessionToken(
  token: string,
): Promise<AdminSessionClaims | null> {
  try {
    const secret = getAuthSecretNullable();
    if (!secret) {
      return null;
    }

    const { payload } = await jwtVerify(token, secret, {
      issuer: SESSION_ISSUER,
      audience: SESSION_AUDIENCE,
      algorithms: ["HS256"],
    });

    return toSessionClaims(payload);
  } catch {
    return null;
  }
}
