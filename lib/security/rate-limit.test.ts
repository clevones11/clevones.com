import assert from "node:assert/strict";
import { before, describe, it } from "node:test";

import {
  ACCOUNT_LOCKOUT,
  RATE_LIMIT_POLICIES,
  clearAccountFailures,
  consumeQuota,
  createMemoryRateLimitStore,
  fingerprintSubject,
  getAccountLock,
  isQuotaExhausted,
  lockDurationMs,
  registerAccountFailure,
} from "@/lib/security/rate-limit";

before(() => {
  process.env.AUTH_SECRET ??= "unit-test-auth-secret-with-at-least-32-chars";
});

const at = (minutes: number) => new Date(Date.UTC(2026, 10, 26, 12, 0, 0) + minutes * 60_000);

describe("persistent rate limit logic", () => {
  it("never stores the subject in clear", () => {
    const hash = fingerprintSubject("login-ip", "203.0.113.7");
    assert.doesNotMatch(hash, /203/);
    assert.notEqual(hash, fingerprintSubject("contact-ip", "203.0.113.7"));
  });

  it("allows the quota then refuses with Retry-After", async () => {
    const store = createMemoryRateLimitStore();
    const policy = RATE_LIMIT_POLICIES.contactIp;
    for (let i = 0; i < policy.limit; i += 1) {
      const result = await consumeQuota(store, policy, "203.0.113.7", at(0));
      assert.equal(result.limited, false);
    }
    const refused = await consumeQuota(store, policy, "203.0.113.7", at(1));
    assert.deepEqual(refused, { limited: true, retryAfterSeconds: 9 * 60 });
    assert.equal(await isQuotaExhausted(store, policy, "203.0.113.7", at(1)), true);
    // Another IP is not affected.
    assert.equal((await consumeQuota(store, policy, "198.51.100.1", at(1))).limited, false);
  });

  it("opens a new window once the previous one ended", async () => {
    const store = createMemoryRateLimitStore();
    const policy = RATE_LIMIT_POLICIES.contactIp;
    for (let i = 0; i <= policy.limit; i += 1) {
      await consumeQuota(store, policy, "ip", at(0));
    }
    assert.equal((await consumeQuota(store, policy, "ip", at(11))).limited, false);
  });

  it("locks an account after 5 failures, then doubles the lock, capped at 24 h", async () => {
    assert.equal(lockDurationMs(1), 15 * 60_000);
    assert.equal(lockDurationMs(2), 30 * 60_000);
    assert.equal(lockDurationMs(3), 60 * 60_000);
    assert.equal(lockDurationMs(20), ACCOUNT_LOCKOUT.maxLockMs);

    const store = createMemoryRateLimitStore();
    for (let i = 1; i < ACCOUNT_LOCKOUT.threshold; i += 1) {
      const outcome = await registerAccountFailure(store, "Admin@Example.test", at(0));
      assert.deepEqual(outcome, { locked: false, failures: i });
    }
    const first = await registerAccountFailure(store, "admin@example.test", at(1));
    assert.equal(first.locked, true);
    assert.equal(first.locked && first.lockLevel, 1);
    assert.deepEqual(await getAccountLock(store, "ADMIN@example.test", at(10)), {
      locked: true,
      lockedUntil: at(16),
    });
    assert.equal((await getAccountLock(store, "admin@example.test", at(17))).locked, false);

    for (let i = 0; i < ACCOUNT_LOCKOUT.threshold; i += 1) {
      await registerAccountFailure(store, "admin@example.test", at(40));
    }
    const second = await getAccountLock(store, "admin@example.test", at(41));
    assert.deepEqual(second, { locked: true, lockedUntil: at(70) });
  });

  it("locks unknown accounts exactly like real ones", async () => {
    const store = createMemoryRateLimitStore();
    for (let i = 0; i < ACCOUNT_LOCKOUT.threshold; i += 1) {
      await registerAccountFailure(store, "nobody@example.test", at(0));
    }
    assert.equal((await getAccountLock(store, "nobody@example.test", at(1))).locked, true);
  });

  it("forgets the lock level 24 h after the last lock ended", async () => {
    const store = createMemoryRateLimitStore();
    const lockAt = async (minutes: number) => {
      for (let i = 0; i < ACCOUNT_LOCKOUT.threshold; i += 1) {
        await registerAccountFailure(store, "decay@example.test", at(minutes));
      }
      return (await getAccountLock(store, "decay@example.test", at(minutes))).lockedUntil;
    };
    assert.deepEqual(await lockAt(0), at(15));
    assert.deepEqual(await lockAt(20), at(50));
    assert.deepEqual(await lockAt(50 + 24 * 60 + 1), at(50 + 24 * 60 + 16));
  });

  it("clears failures and lock level after a successful login", async () => {
    const store = createMemoryRateLimitStore();
    for (let i = 0; i < ACCOUNT_LOCKOUT.threshold - 1; i += 1) {
      await registerAccountFailure(store, "user@example.test", at(0));
    }
    await clearAccountFailures(store, "user@example.test");
    const outcome = await registerAccountFailure(store, "user@example.test", at(1));
    assert.deepEqual(outcome, { locked: false, failures: 1 });
  });
});
