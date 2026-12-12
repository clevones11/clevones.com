import type { UserStatus } from "@/lib/auth/admin-access";

export const staffRoles = ["STAFF_MEMBER", "STAFF_MANAGER"] as const;
export type StaffRole = (typeof staffRoles)[number];
export type AccountType = "EXTERNAL" | "STAFF";

export type StaffActor = {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  staffRole: StaffRole;
  /** Last verified second factor (seconds since epoch). */
  mfaVerifiedAt?: number;
};

/**
 * Every permission of the workspace. The admin console roles never appear
 * here: a technical administrator without a staff role has no access at all.
 */
const permissions = {
  "report.write": ["STAFF_MEMBER"],
  "report.readAll": ["STAFF_MANAGER"],
  "report.review": ["STAFF_MANAGER"],
  "dashboard.read": ["STAFF_MANAGER"],
  "report.export": ["STAFF_MANAGER"],
  "settings.manage": ["STAFF_MANAGER"],
} as const satisfies Record<string, readonly StaffRole[]>;

export type Permission = keyof typeof permissions;

export function can(actor: Pick<StaffActor, "staffRole">, permission: Permission): boolean {
  return (permissions[permission] as readonly StaffRole[]).includes(actor.staffRole);
}

export function isStaffRole(value: unknown): value is StaffRole {
  return staffRoles.includes(value as StaffRole);
}

type StaffAccount = { accountType: AccountType; staffRole: StaffRole | null; status: UserStatus };

/** Password step: an active STAFF account holding a workspace role. */
export function getStaffDenialReason(user: StaffAccount): string | null {
  if (user.accountType !== "STAFF") return "not_staff";
  if (!isStaffRole(user.staffRole)) return "no_staff_role";
  if (user.status !== "ACTIVE") return "inactive";
  return null;
}

/** Sessions also need MFA enrolled and verified. No flag can relax this. */
export function getStaffSessionDenialReason(
  user: StaffAccount & { mfaEnabled: boolean },
  mfaVerifiedAt: number | undefined,
): string | null {
  return (
    getStaffDenialReason(user) ??
    (!user.mfaEnabled ? "mfa_not_enrolled" : mfaVerifiedAt === undefined ? "mfa_not_verified" : null)
  );
}
