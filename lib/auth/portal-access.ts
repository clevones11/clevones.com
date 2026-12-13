import type { UserRole, UserStatus } from "@/lib/auth/admin-access";
import type { AccountType } from "@/lib/workspace/roles";

type PortalAccount = { role: UserRole; status: UserStatus; accountType: AccountType };

export type PortalActor = {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  role: UserRole;
  mfaEnabled?: boolean;
};

export function canAccessPortal(
  user: Pick<{ role: UserRole; status: UserStatus }, "role" | "status">,
): boolean {
  return user.status === "ACTIVE";
}

/** Clients only: team accounts have their own workspace. */
export function canSignInAsPortalUser(user: PortalAccount): boolean {
  return user.role === "USER" && user.accountType === "EXTERNAL" && user.status === "ACTIVE";
}

export function getPortalAccessDenialReason(
  user: Pick<{ role: UserRole; status: UserStatus }, "role" | "status">,
): string | null {
  if (user.status === "DISABLED") {
    return "disabled";
  }
  if (user.status === "PENDING") {
    return "pending";
  }
  if (user.status !== "ACTIVE") {
    return "inactive";
  }
  return null;
}

export function getPortalSignInDenialReason(user: PortalAccount): string | null {
  if (user.role !== "USER") {
    return "insufficient_role";
  }
  if (user.accountType !== "EXTERNAL") {
    return "staff_account";
  }
  return getPortalAccessDenialReason(user);
}

export function toPortalActor(
  user: Pick<
    {
      id: string;
      email: string;
      firstName: string;
      lastName: string;
      role: UserRole;
    },
    "id" | "email" | "firstName" | "lastName" | "role"
  >,
): PortalActor {
  return {
    id: user.id,
    email: user.email,
    firstName: user.firstName,
    lastName: user.lastName,
    role: user.role,
  };
}

/** A portal account with MFA enabled needs a session that passed it. */
export function isPortalMfaSatisfied(
  user: { mfaEnabled: boolean },
  mfaVerifiedAt: number | undefined,
): boolean {
  return !user.mfaEnabled || mfaVerifiedAt !== undefined;
}
