import assert from "node:assert/strict";
import { test } from "node:test";

import {
  adminRoutes,
  authRoutes,
  isAdminPath,
  isAdminProtectedPath,
  isAdminPublicPath,
  isProtectedPath,
  platformRoutes,
  safeAdminCallbackUrl,
  safePortalCallbackUrl,
} from "@/lib/auth/routes";

test("admin login paths stay public while the console is protected", () => {
  assert.equal(isAdminPublicPath(adminRoutes.login), true);
  assert.equal(isAdminPublicPath(adminRoutes.mfaVerify), true);
  assert.equal(isAdminProtectedPath(adminRoutes.login), false);
  assert.equal(isAdminProtectedPath(adminRoutes.mfaVerify), false);

  assert.equal(isAdminProtectedPath(adminRoutes.root), true);
  assert.equal(isAdminProtectedPath(adminRoutes.dashboard), true);
  assert.equal(isAdminProtectedPath(adminRoutes.securityMfa), true);
  assert.equal(isAdminProtectedPath(adminRoutes.cms), true);
  assert.equal(isAdminProtectedPath(adminRoutes.analytics), true);
  assert.equal(isAdminProtectedPath(adminRoutes.users), true);
  // Console X200 retirée (T107) : le chemin reste sous la protection /admin.
  assert.equal(isAdminProtectedPath("/admin/x200"), true);
  assert.equal(isAdminPublicPath(adminRoutes.dashboard), false);
  assert.equal(isAdminPublicPath(adminRoutes.securityMfa), false);
  assert.equal(isAdminPublicPath(adminRoutes.cms), false);
  assert.equal(isAdminPublicPath(adminRoutes.analytics), false);
});

test("non-admin paths are not classified as the admin console", () => {
  assert.equal(isAdminPath("/"), false);
  assert.equal(isAdminPath("/portal"), false);
  assert.equal(isAdminProtectedPath("/portal"), false);
  assert.equal(isProtectedPath("/portal"), true);
});

test("admin callback URLs reject open redirects and non-admin paths", () => {
  assert.equal(safeAdminCallbackUrl(null), adminRoutes.dashboard);
  assert.equal(
    safeAdminCallbackUrl("/admin/security/mfa"),
    "/admin/security/mfa",
  );
  assert.equal(safeAdminCallbackUrl("//evil.example"), adminRoutes.dashboard);
  assert.equal(
    safeAdminCallbackUrl("https://evil.example/admin"),
    adminRoutes.dashboard,
  );
  assert.equal(safeAdminCallbackUrl("/portal"), "/portal");
  assert.equal(safeAdminCallbackUrl("/admin/login"), adminRoutes.dashboard);
});

test("portal callback URLs stay on portal and reject admin or open redirects", () => {
  assert.equal(safePortalCallbackUrl(null), platformRoutes.portal);
  assert.equal(safePortalCallbackUrl("/portal/payments"), "/portal/payments");
  assert.equal(safePortalCallbackUrl("/admin/dashboard"), platformRoutes.portal);
  assert.equal(safePortalCallbackUrl("//evil.example"), platformRoutes.portal);
  assert.equal(
    safePortalCallbackUrl("https://evil.example/portal"),
    platformRoutes.portal,
  );
});

test("authRoutes expose sign-in and sign-out paths", () => {
  assert.equal(authRoutes.signIn, "/sign-in");
  assert.equal(authRoutes.signOut, "/sign-out");
});
