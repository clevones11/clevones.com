import assert from "node:assert/strict";
import { test } from "node:test";

import { authCookieName } from "@/lib/auth/cookie-names";
import { verifyPortalSessionToken } from "@/lib/auth/portal-session-token";
import { createAdminSessionToken, verifyAdminSessionToken } from "@/lib/auth/session-token";
import {
  STAFF_SESSION_COOKIE,
  STAFF_SESSION_IDLE_SECONDS,
  createStaffSessionToken,
  getStaffSessionCookieOptions,
  verifyStaffSessionToken,
} from "@/lib/workspace/session-token";

process.env.AUTH_SECRET = "unit-test-auth-secret-with-at-least-32-chars";
const now = Math.floor(Date.now() / 1000);
const claims = { sub: "staff-1", mfaAt: now, sv: 0, authAt: now, lastSeenAt: now };

test("workspace, console and portal tokens are not interchangeable", async () => {
  const token = await createStaffSessionToken(claims);
  assert.deepEqual(await verifyStaffSessionToken(token), claims);
  assert.equal(await verifyAdminSessionToken(token), null);
  assert.equal(await verifyPortalSessionToken(token), null);
  const admin = await createAdminSessionToken({ sub: "staff-1", email: "a@example.test", role: "ADMIN", mfaAt: now, sv: 0 });
  assert.equal(await verifyStaffSessionToken(admin), null);
});

test("idle and absolute limits are enforced on the server", async () => {
  const idle = await createStaffSessionToken({ ...claims, lastSeenAt: now - STAFF_SESSION_IDLE_SECONDS });
  assert.equal(await verifyStaffSessionToken(idle), null);
  const old = await createStaffSessionToken({ ...claims, authAt: now - 8 * 3600 });
  assert.equal(await verifyStaffSessionToken(old), null);
});

test("the cookie is host-only, with the __Host- prefix in production", () => {
  assert.equal(authCookieName(STAFF_SESSION_COOKIE, "production"), "__Host-staff_session");
  const options = getStaffSessionCookieOptions();
  assert.equal("domain" in options, false);
  assert.deepEqual([options.httpOnly, options.sameSite, options.path], [true, "strict", "/"]);
});
