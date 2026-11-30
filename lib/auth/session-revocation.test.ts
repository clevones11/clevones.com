import assert from "node:assert/strict";
import { test } from "node:test";

import { authCookieName, readSessionCookie, secureCookieBase } from "@/lib/auth/cookie-names";
import { notifySecurityEvent } from "@/lib/auth/security-notify";
import { getAdminSessionTtlSeconds } from "@/lib/auth/session-cookie";
import { createAdminSessionToken, verifyAdminSessionToken } from "@/lib/auth/session-token";
import { createMemoryEmailProvider } from "@/lib/email/providers";

process.env.AUTH_SECRET = "unit-test-auth-secret-with-at-least-32-chars";
const base = { sub: "u1", email: "a@example.test", role: "ADMIN", mfaAt: 1, sv: 3 } as const;
const now = () => Math.floor(Date.now() / 1000);

test("the session version and timestamps travel in the token", async () => {
  const claims = await verifyAdminSessionToken(await createAdminSessionToken(base));
  assert.equal(claims?.sv, 3);
  assert.ok(Math.abs((claims?.authAt ?? 0) - now()) <= 1);
});

test("30 minutes of inactivity end the session", async () => {
  const fresh = await createAdminSessionToken({ ...base, authAt: now() - 3600, lastSeenAt: now() - 29 * 60 });
  const idle = await createAdminSessionToken({ ...base, authAt: now() - 3600, lastSeenAt: now() - 30 * 60 });
  assert.ok(await verifyAdminSessionToken(fresh));
  assert.equal(await verifyAdminSessionToken(idle), null);
});

test("renewal never extends the 8 hour limit", async () => {
  const eightHours = 8 * 3600;
  process.env.AUTH_SESSION_TTL_SECONDS = String(24 * 3600);
  assert.equal(getAdminSessionTtlSeconds(), eightHours);
  delete process.env.AUTH_SESSION_TTL_SECONDS;
  const old = await createAdminSessionToken({ ...base, authAt: now() - eightHours, lastSeenAt: now() });
  assert.equal(await verifyAdminSessionToken(old), null);
});

test("production cookies are __Host-: secure, host-only, root path", () => {
  assert.equal(authCookieName("admin_session", "production"), "__Host-admin_session");
  assert.equal(authCookieName("admin_session", "development"), "admin_session");
  const options = secureCookieBase("production");
  assert.deepEqual(options, { httpOnly: true, secure: true, sameSite: "strict", path: "/" });
  assert.equal("domain" in options, false);
});

test("the prefixed cookie wins over a planted legacy one", () => {
  const saved = process.env.NODE_ENV;
  Object.assign(process.env, { NODE_ENV: "production" });
  try {
    const jar = new Map([["s", { value: "planted" }], ["__Host-s", { value: "real" }]]);
    assert.deepEqual(readSessionCookie(jar, "s"), { token: "real", legacy: false });
    jar.delete("__Host-s");
    assert.deepEqual(readSessionCookie(jar, "s"), { token: "planted", legacy: true });
  } finally {
    Object.assign(process.env, { NODE_ENV: saved });
  }
});

test("security e-mails are sent only through a delivering provider", async () => {
  const memory = createMemoryEmailProvider();
  assert.equal(await notifySecurityEvent("a@example.test", "ACCOUNT_LOCKED", memory), false);
  assert.equal(memory.outbox.length, 0);
  const real = { ...memory, name: "smtp" };
  assert.equal(await notifySecurityEvent("a@example.test", "ACCOUNT_LOCKED", real), true);
  assert.equal(memory.outbox.length, 1);
});
