import assert from "node:assert/strict";
import { test } from "node:test";

import { getAdminSessionDenialReason } from "@/lib/auth/admin-access";
import {
  ADMIN_ENROLL_TOKEN,
  createMfaChallengeToken,
  PORTAL_LOGIN_TOKEN,
  verifyMfaChallengeToken,
} from "@/lib/auth/mfa-challenge-token";
import { isPortalMfaSatisfied } from "@/lib/auth/portal-access";
import { createPortalSessionToken, verifyPortalSessionToken } from "@/lib/auth/portal-session-token";
import { createAdminSessionToken, verifyAdminSessionToken } from "@/lib/auth/session-token";
import { isStepUpFresh, nowSeconds, STEP_UP_MAX_AGE_SECONDS } from "@/lib/auth/step-up";
import { stepUpRequiredResponse } from "@/lib/auth/step-up-response";

process.env.AUTH_SECRET = "unit-test-auth-secret-with-at-least-32-chars";

const admin = { role: "ADMIN", status: "ACTIVE", mfaEnabled: true } as const;

test("console sessions require an enrolled and verified second factor", () => {
  assert.equal(getAdminSessionDenialReason(admin, 1), null);
  for (const role of ["ADMIN", "SUPER_ADMIN"] as const) {
    assert.equal(getAdminSessionDenialReason({ ...admin, role, mfaEnabled: false }, 1), "mfa_not_enrolled");
    assert.equal(getAdminSessionDenialReason({ ...admin, role }, undefined), "mfa_not_verified");
  }
  assert.equal(getAdminSessionDenialReason({ ...admin, status: "DISABLED" }, 1), "disabled");
  assert.equal(getAdminSessionDenialReason({ ...admin, role: "USER" }, 1), "insufficient_role");
});

test("no environment flag relaxes mandatory MFA, in production or elsewhere", () => {
  const saved = { ...process.env };
  try {
    for (const NODE_ENV of ["production", "development", "test"]) {
      Object.assign(process.env, {
        NODE_ENV,
        X200_E2E: "1",
        CI: "true",
        X200_PRIVILEGED_MFA_MOCK: "true",
        X200_ALLOW_PROD_CONTROL: "true",
      });
      assert.equal(getAdminSessionDenialReason({ ...admin, mfaEnabled: false }, 1), "mfa_not_enrolled");
      assert.equal(isStepUpFresh(undefined), false);
    }
  } finally {
    process.env = saved;
  }
});

test("portal MFA is optional until enabled on the account", () => {
  assert.equal(isPortalMfaSatisfied({ mfaEnabled: false }, undefined), true);
  assert.equal(isPortalMfaSatisfied({ mfaEnabled: true }, undefined), false);
  assert.equal(isPortalMfaSatisfied({ mfaEnabled: true }, 1), true);
});

test("step-up expires after ten minutes and refuses future timestamps", () => {
  const now = Date.now();
  assert.equal(isStepUpFresh(nowSeconds(now), now), true);
  assert.equal(isStepUpFresh(nowSeconds(now) - STEP_UP_MAX_AGE_SECONDS + 1, now), true);
  assert.equal(isStepUpFresh(nowSeconds(now) - STEP_UP_MAX_AGE_SECONDS, now), false);
  assert.equal(isStepUpFresh(nowSeconds(now) + 60, now), false);
  assert.equal(stepUpRequiredResponse({ mfaVerifiedAt: nowSeconds() }), null);
  assert.equal(stepUpRequiredResponse({})?.status, 403);
});

test("mfa_at survives the session tokens and stays absent by default", async () => {
  const base = { sub: "u1", email: "a@example.test" };
  const withMfa = await createAdminSessionToken({ ...base, role: "ADMIN", mfaAt: 42 });
  assert.equal((await verifyAdminSessionToken(withMfa))?.mfaAt, 42);
  const without = await createAdminSessionToken({ ...base, role: "ADMIN" });
  assert.equal((await verifyAdminSessionToken(without))?.mfaAt, undefined);
  const portal = await createPortalSessionToken({ ...base, role: "USER", mfaAt: 7 });
  assert.equal((await verifyPortalSessionToken(portal))?.mfaAt, 7);
});

test("enrollment, admin and portal challenge tokens are not interchangeable", async () => {
  const claims = { sub: "u1", jti: "c1" };
  const enroll = await createMfaChallengeToken(claims, ADMIN_ENROLL_TOKEN);
  const portal = await createMfaChallengeToken(claims, PORTAL_LOGIN_TOKEN);
  const login = await createMfaChallengeToken(claims);
  assert.ok(await verifyMfaChallengeToken(enroll, ADMIN_ENROLL_TOKEN));
  assert.ok(await verifyMfaChallengeToken(portal, PORTAL_LOGIN_TOKEN));
  for (const [token, options] of [
    [enroll, undefined],
    [portal, undefined],
    [login, ADMIN_ENROLL_TOKEN],
    [portal, ADMIN_ENROLL_TOKEN],
    [enroll, PORTAL_LOGIN_TOKEN],
  ] as const) {
    assert.equal(await verifyMfaChallengeToken(token, options), null);
  }
  assert.equal(await verifyAdminSessionToken(enroll), null);
});
