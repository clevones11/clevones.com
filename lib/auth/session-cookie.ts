import { secureCookieBase } from "@/lib/auth/cookie-names";

export const ADMIN_SESSION_COOKIE = "admin_session";

const DEFAULT_SESSION_TTL_SECONDS = 60 * 60 * 8;

export function getAdminSessionTtlSeconds(): number {
  const raw = process.env.AUTH_SESSION_TTL_SECONDS;
  if (!raw) {
    return DEFAULT_SESSION_TTL_SECONDS;
  }

  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed) || parsed < 60 || parsed > DEFAULT_SESSION_TTL_SECONDS) {
    return DEFAULT_SESSION_TTL_SECONDS;
  }

  return parsed;
}

/** Server-side inactivity limit, enforced on every token verification. */
export const ADMIN_SESSION_IDLE_SECONDS = 30 * 60;
/** Sliding renewal happens at most once per minute. */
export const ADMIN_SESSION_RENEW_SECONDS = 60;

export function getAdminSessionCookieOptions() {
  return { ...secureCookieBase(), maxAge: getAdminSessionTtlSeconds() };
}
