import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

import { accountFieldsFor, canAssignStaffRole } from "@/lib/auth/managed-users";
import { ReportAccessError, loadReportForActor, reportScope, reportWhere, type WorkspaceDb } from "@/lib/workspace/access";
import { can, getStaffDenialReason, getStaffSessionDenialReason, type Permission } from "@/lib/workspace/roles";

const member = { id: "member-1", staffRole: "STAFF_MEMBER" } as const;
const manager = { id: "manager-1", staffRole: "STAFF_MANAGER" } as const;

test("permissions by role", () => {
  const expected: Record<Permission, [member: boolean, manager: boolean]> = {
    "report.write": [true, false],
    "report.readAll": [false, true],
    "report.review": [false, true],
    "dashboard.read": [false, true],
    "report.export": [false, true],
    "settings.manage": [false, true],
  };
  for (const [permission, [forMember, forManager]] of Object.entries(expected)) {
    assert.equal(can(member, permission as Permission), forMember, permission);
    assert.equal(can(manager, permission as Permission), forManager, permission);
  }
});

test("a member's scope is always their own reports, whatever the filters", () => {
  assert.deepEqual(reportScope(member), { authorId: "member-1" });
  assert.deepEqual(reportScope(manager), {});
  // Asking for somebody else adds a condition, it never replaces the scope.
  assert.deepEqual(reportWhere(member, { authorId: "member-2" }), {
    AND: [{ authorId: "member-1" }, { authorId: "member-2" }],
  });
});

test("loadReportForActor: 403 for a member, 404 for a manager, scope in the query", async () => {
  const queries: unknown[] = [];
  const empty = {
    activityReport: { findFirst: async (query: { where: unknown }) => (queries.push(query.where), null) },
  } as unknown as WorkspaceDb;
  const statusOf = async (actor: typeof member | typeof manager) => {
    try {
      await loadReportForActor(actor, "report-9", empty);
    } catch (error) {
      return error instanceof ReportAccessError ? error.status : error;
    }
  };
  assert.equal(await statusOf(member), 403);
  assert.equal(await statusOf(manager), 404);
  assert.deepEqual(queries[0], { AND: [{ id: "report-9" }, { authorId: "member-1" }] });
});

test("reports, figures and comments are only read in access.ts", () => {
  const root = process.cwd();
  const files = ["app", "components", "lib", "middleware.ts"].flatMap((entry) =>
    entry.endsWith(".ts")
      ? [entry]
      : readdirSync(join(root, entry), { recursive: true, encoding: "utf8" })
          .filter((file) => /\.tsx?$/.test(file) && !/\.test\.ts$/.test(file))
          .map((file) => join(entry, file)),
  );
  const read = /\b(?:activityReport|reportMetric|reportComment)\s*\.\s*(?:find|aggregate|groupBy|count)/;
  const offenders = files.filter(
    (file) => file !== join("lib", "workspace", "access.ts") && read.test(readFileSync(join(root, file), "utf8")),
  );
  assert.ok(files.length > 100);
  assert.deepEqual(offenders, []);
});

test("sign-in needs an active STAFF account with a role, a session also needs MFA", () => {
  const staff = { accountType: "STAFF", staffRole: "STAFF_MEMBER", status: "ACTIVE", mfaEnabled: true } as const;
  assert.equal(getStaffSessionDenialReason(staff, 1), null);
  assert.equal(getStaffDenialReason({ ...staff, accountType: "EXTERNAL" }), "not_staff");
  // A technical administrator without a workspace role.
  assert.equal(getStaffDenialReason({ ...staff, staffRole: null }), "no_staff_role");
  assert.equal(getStaffDenialReason({ ...staff, status: "DISABLED" }), "inactive");
  assert.equal(getStaffSessionDenialReason({ ...staff, mfaEnabled: false }, 1), "mfa_not_enrolled");
  assert.equal(getStaffSessionDenialReason(staff, undefined), "mfa_not_verified");
});

test("only a SUPER_ADMIN grants or removes STAFF_MANAGER", () => {
  assert.equal(canAssignStaffRole("ADMIN", null, "STAFF_MEMBER"), true);
  assert.equal(canAssignStaffRole("ADMIN", null, "STAFF_MANAGER"), false);
  assert.equal(canAssignStaffRole("ADMIN", "STAFF_MANAGER", null), false);
  assert.equal(canAssignStaffRole("SUPER_ADMIN", "STAFF_MEMBER", "STAFF_MANAGER"), true);
  assert.deepEqual(accountFieldsFor("STAFF_MEMBER"), { role: "USER", accountType: "STAFF", staffRole: "STAFF_MEMBER" });
  assert.deepEqual(accountFieldsFor("USER"), { role: "USER", accountType: "EXTERNAL", staffRole: null });
  assert.deepEqual(accountFieldsFor("ADMIN"), { role: "ADMIN", accountType: "STAFF", staffRole: null });
});
