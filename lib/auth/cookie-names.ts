/**
 * Authentication cookies: host-only, `HttpOnly`, `SameSite=Strict`, `Path=/`,
 * and in production `Secure` with the `__Host-` prefix (a sub-domain can
 * neither read nor plant them).
 */
export const ADMIN_MFA_ENROLL_COOKIE = "admin_mfa_enroll";
export const STAFF_MFA_CHALLENGE_COOKIE = "staff_mfa_challenge";
export const STAFF_MFA_ENROLL_COOKIE = "staff_mfa_enroll";
export const PORTAL_MFA_CHALLENGE_COOKIE = "portal_mfa_challenge";

export function authCookieName(base: string, nodeEnv = process.env.NODE_ENV): string {
  return nodeEnv === "production" ? `__Host-${base}` : base;
}

export function secureCookieBase(nodeEnv = process.env.NODE_ENV) {
  return {
    httpOnly: true,
    secure: nodeEnv === "production",
    sameSite: "strict" as const,
    path: "/",
  };
}

type CookieReader = { get(name: string): { value: string } | undefined };

export function readAuthCookie(store: CookieReader, base: string): string | undefined {
  return store.get(authCookieName(base))?.value;
}

/**
 * Session cookie, with read-only compatibility for sessions opened before
 * the `__Host-` prefix. The caller must refuse a `legacy` token that carries
 * a session version: only pre-deployment tokens lack it, and they expire by
 * themselves within one session.
 */
export function readSessionCookie(
  store: CookieReader,
  base: string,
): { token: string; legacy: boolean } | null {
  const current = readAuthCookie(store, base);
  if (current) {
    return { token: current, legacy: false };
  }
  const old = store.get(base)?.value;
  return old ? { token: old, legacy: true } : null;
}
