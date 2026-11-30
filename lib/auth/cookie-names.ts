/** Base attributes of every authentication cookie: host-only, HttpOnly, Strict. */
export const ADMIN_MFA_ENROLL_COOKIE = "admin_mfa_enroll";
export const PORTAL_MFA_CHALLENGE_COOKIE = "portal_mfa_challenge";

export function secureCookieBase(nodeEnv = process.env.NODE_ENV) {
  return {
    httpOnly: true,
    secure: nodeEnv === "production",
    sameSite: "strict" as const,
    path: "/",
  };
}
