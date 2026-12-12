import assert from "node:assert/strict";
import { test } from "node:test";

import {
  canAccessPortal,
  canSignInAsPortalUser,
  getPortalAccessDenialReason,
  getPortalSignInDenialReason,
  toPortalActor,
} from "@/lib/auth/portal-access";

test("ACTIVE USER can sign in and access the portal", () => {
  const user = { role: "USER" as const, status: "ACTIVE" as const, accountType: "EXTERNAL" as const };
  assert.equal(canSignInAsPortalUser(user), true);
  assert.equal(canAccessPortal(user), true);
  assert.equal(getPortalSignInDenialReason(user), null);
  assert.equal(getPortalAccessDenialReason(user), null);
});

test("ADMIN and SUPER_ADMIN cannot use portal sign-in credentials path", () => {
  assert.equal(
    canSignInAsPortalUser({ role: "ADMIN", status: "ACTIVE", accountType: "EXTERNAL" }),
    false,
  );
  assert.equal(
    canSignInAsPortalUser({ role: "SUPER_ADMIN", status: "ACTIVE", accountType: "EXTERNAL" }),
    false,
  );
  assert.equal(
    getPortalSignInDenialReason({ role: "ADMIN", status: "ACTIVE", accountType: "EXTERNAL" }),
    "insufficient_role",
  );
  // Admins may still reach portal via admin_session + requirePortalActor.
  assert.equal(canAccessPortal({ role: "ADMIN", status: "ACTIVE" }), true);
});

test("inactive USER is denied portal sign-in", () => {
  assert.equal(
    canSignInAsPortalUser({ role: "USER", status: "DISABLED", accountType: "EXTERNAL" }),
    false,
  );
  assert.equal(
    getPortalSignInDenialReason({ role: "USER", status: "PENDING", accountType: "EXTERNAL" }),
    "pending",
  );
  assert.equal(
    getPortalAccessDenialReason({ role: "USER", status: "DISABLED" }),
    "disabled",
  );
});

test("toPortalActor maps USER fields", () => {
  assert.deepEqual(
    toPortalActor({
      id: "user-1",
      email: "user@example.test",
      firstName: "Pat",
      lastName: "Client",
      role: "USER",
    }),
    {
      id: "user-1",
      email: "user@example.test",
      firstName: "Pat",
      lastName: "Client",
      role: "USER",
    },
  );
});

test("a STAFF account never enters the client portal", () => {
  const staff = { role: "USER", status: "ACTIVE", accountType: "STAFF" } as const;
  assert.equal(canSignInAsPortalUser(staff), false);
  assert.equal(getPortalSignInDenialReason(staff), "staff_account");
});
