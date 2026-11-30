/**
 * Persistent rate limits and progressive account lockout.
 *
 * Storage is PostgreSQL (`RateLimitBucket`), so counters survive restarts and
 * are shared by every Node process. Subjects (e-mail, IP, user id) are never
 * stored in clear: only an HMAC fingerprint keyed from `AUTH_SECRET`.
 *
 * The decision logic is pure and works on any `RateLimitStore`; unit tests
 * use the in-memory store, the PostgreSQL store is covered by
 * `lib/auth/integration/rate-limit-postgres.test.ts` in CI.
 */

import { createHmac, hkdfSync } from "node:crypto";

export type BucketState = {
  count: number;
  windowEndsAt: Date;
  lockedUntil: Date | null;
  lockLevel: number;
};

export interface RateLimitStore {
  /** Atomically count one event; opens a new window when the old one ended. */
  hit(scope: string, keyHash: string, windowMs: number, now: Date): Promise<BucketState>;
  peek(scope: string, keyHash: string): Promise<BucketState | null>;
  /** Clear the counter (and the lock) after a success. */
  reset(scope: string, keyHash: string): Promise<void>;
  /** Start a lock and clear the counter. */
  lock(scope: string, keyHash: string, lockedUntil: Date, lockLevel: number): Promise<void>;
}

export type QuotaPolicy = { scope: string; limit: number; windowMs: number };

export const RATE_LIMIT_POLICIES = {
  /** Public contact form, per client IP. */
  contactIp: { scope: "contact-ip", limit: 5, windowMs: 10 * 60 * 1000 },
  /** Failed logins (admin or portal), per client IP. */
  loginIp: { scope: "login-ip", limit: 30, windowMs: 15 * 60 * 1000 },
} as const satisfies Record<string, QuotaPolicy>;

export const ACCOUNT_LOCKOUT = {
  scope: "login-account",
  /** Failures before the first lock. */
  threshold: 5,
  /** Failures are counted over this window. */
  windowMs: 15 * 60 * 1000,
  /** First lock: 15 min, then doubled at each new lock. */
  baseLockMs: 15 * 60 * 1000,
  /** Ceiling: 24 h. */
  maxLockMs: 24 * 60 * 60 * 1000,
} as const;

let cachedKey: { secret: string; key: Buffer } | null = null;

function fingerprintKey(): Buffer {
  const secret = process.env.AUTH_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error("AUTH_SECRET must be set to fingerprint rate-limit subjects.");
  }
  if (cachedKey?.secret !== secret) {
    cachedKey = {
      secret,
      key: Buffer.from(
        hkdfSync("sha256", secret, "clevones-ratelimit-v1", "rate-limit-bucket", 32),
      ),
    };
  }
  return cachedKey.key;
}

export function fingerprintSubject(scope: string, subject: string): string {
  return createHmac("sha256", fingerprintKey()).update(`${scope}\n${subject}`).digest("base64url");
}

export type QuotaResult =
  | { limited: false; remaining: number }
  | { limited: true; retryAfterSeconds: number };

/** Count one request against a fixed-window quota. */
export async function consumeQuota(
  store: RateLimitStore,
  policy: QuotaPolicy,
  subject: string,
  now = new Date(),
): Promise<QuotaResult> {
  const keyHash = fingerprintSubject(policy.scope, subject);
  const state = await store.hit(policy.scope, keyHash, policy.windowMs, now);
  if (state.count > policy.limit) {
    return {
      limited: true,
      retryAfterSeconds: Math.max(1, Math.ceil((state.windowEndsAt.getTime() - now.getTime()) / 1000)),
    };
  }
  return { limited: false, remaining: policy.limit - state.count };
}

/** Read-only check: has the subject already used its quota? */
export async function isQuotaExhausted(
  store: RateLimitStore,
  policy: QuotaPolicy,
  subject: string,
  now = new Date(),
): Promise<boolean> {
  const state = await store.peek(policy.scope, fingerprintSubject(policy.scope, subject));
  return Boolean(state && state.windowEndsAt > now && state.count >= policy.limit);
}

export async function resetQuota(
  store: RateLimitStore,
  policy: QuotaPolicy,
  subject: string,
): Promise<void> {
  await store.reset(policy.scope, fingerprintSubject(policy.scope, subject));
}

/** Lock duration for the n-th consecutive lock (1-based). */
export function lockDurationMs(lockLevel: number): number {
  const level = Math.max(1, lockLevel);
  const ms = ACCOUNT_LOCKOUT.baseLockMs * 2 ** (level - 1);
  return Math.min(ms, ACCOUNT_LOCKOUT.maxLockMs);
}

/**
 * Account subject = normalised login e-mail, whether or not the account
 * exists: unknown addresses lock exactly like real ones, so the response
 * never reveals which accounts exist.
 */
export function accountSubject(email: string): string {
  return email.trim().toLowerCase();
}

export async function getAccountLock(
  store: RateLimitStore,
  email: string,
  now = new Date(),
): Promise<{ locked: boolean; lockedUntil: Date | null }> {
  const state = await store.peek(
    ACCOUNT_LOCKOUT.scope,
    fingerprintSubject(ACCOUNT_LOCKOUT.scope, accountSubject(email)),
  );
  if (state?.lockedUntil && state.lockedUntil > now) {
    return { locked: true, lockedUntil: state.lockedUntil };
  }
  return { locked: false, lockedUntil: null };
}

export type FailureOutcome =
  | { locked: false; failures: number }
  | { locked: true; lockedUntil: Date; lockLevel: number };

/** Record one failed login; locks the account at the threshold. */
export async function registerAccountFailure(
  store: RateLimitStore,
  email: string,
  now = new Date(),
): Promise<FailureOutcome> {
  const keyHash = fingerprintSubject(ACCOUNT_LOCKOUT.scope, accountSubject(email));
  const state = await store.hit(ACCOUNT_LOCKOUT.scope, keyHash, ACCOUNT_LOCKOUT.windowMs, now);
  if (state.count < ACCOUNT_LOCKOUT.threshold) {
    return { locked: false, failures: state.count };
  }
  // The level decays: a lock that ended more than 24 h ago is forgotten.
  const recent =
    state.lockedUntil !== null &&
    now.getTime() - state.lockedUntil.getTime() < ACCOUNT_LOCKOUT.maxLockMs;
  const lockLevel = (recent ? state.lockLevel : 0) + 1;
  const lockedUntil = new Date(now.getTime() + lockDurationMs(lockLevel));
  await store.lock(ACCOUNT_LOCKOUT.scope, keyHash, lockedUntil, lockLevel);
  return { locked: true, lockedUntil, lockLevel };
}

export async function clearAccountFailures(store: RateLimitStore, email: string): Promise<void> {
  await store.reset(
    ACCOUNT_LOCKOUT.scope,
    fingerprintSubject(ACCOUNT_LOCKOUT.scope, accountSubject(email)),
  );
}

/** In-memory store: unit tests and local tooling only. */
export function createMemoryRateLimitStore(): RateLimitStore & { size(): number } {
  const rows = new Map<string, BucketState>();
  const id = (scope: string, keyHash: string) => `${scope}\u0000${keyHash}`;
  return {
    size: () => rows.size,
    async hit(scope, keyHash, windowMs, now) {
      const key = id(scope, keyHash);
      const existing = rows.get(key);
      if (!existing || existing.windowEndsAt <= now) {
        const next: BucketState = {
          count: 1,
          windowEndsAt: new Date(now.getTime() + windowMs),
          lockedUntil: existing?.lockedUntil ?? null,
          lockLevel: existing?.lockLevel ?? 0,
        };
        rows.set(key, next);
        return { ...next };
      }
      existing.count += 1;
      return { ...existing };
    },
    async peek(scope, keyHash) {
      const row = rows.get(id(scope, keyHash));
      return row ? { ...row } : null;
    },
    async reset(scope, keyHash) {
      rows.delete(id(scope, keyHash));
    },
    async lock(scope, keyHash, lockedUntil, lockLevel) {
      const key = id(scope, keyHash);
      const existing = rows.get(key);
      rows.set(key, {
        count: 0,
        windowEndsAt: existing?.windowEndsAt ?? lockedUntil,
        lockedUntil,
        lockLevel,
      });
    },
  };
}
