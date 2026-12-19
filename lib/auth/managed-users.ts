import { z } from "zod";

import type { UserRole, UserStatus } from "@/lib/auth/admin-access";
import { hashPassword } from "@/lib/auth/password";
import { normalizeEmail, normalizePersonName } from "@/lib/auth/normalize";
import { evaluatePasswordStrength } from "@/lib/validation/password-policy";
import { prisma } from "@/lib/db/prisma";
import { isStaffRole, type AccountType, type StaffRole } from "@/lib/workspace/roles";

/** What an administrator can create: a client, an administrator or a team account. */
export const managedAccountKinds = ["USER", "ADMIN", "STAFF_MEMBER", "STAFF_MANAGER"] as const;
export type ManagedAccountKind = (typeof managedAccountKinds)[number];

/** Team accounts keep the lowest console role: they never enter /admin. */
export function accountFieldsFor(kind: ManagedAccountKind) {
  return isStaffRole(kind)
    ? ({ role: "USER", accountType: "STAFF", staffRole: kind } as const)
    : ({ role: kind, accountType: kind === "ADMIN" ? "STAFF" : "EXTERNAL", staffRole: null } as const);
}

/**
 * STAFF_MANAGER opens every report: only a SUPER_ADMIN grants or removes it,
 * so a technical administrator cannot give themself that access.
 */
export function canAssignStaffRole(actorRole: UserRole, current: StaffRole | null, next: StaffRole | null): boolean {
  return actorRole === "SUPER_ADMIN" || (current !== "STAFF_MANAGER" && next !== "STAFF_MANAGER");
}

export class ManagedUserError extends Error {
  constructor(
    message: string,
    readonly code:
      | "INVALID_INPUT"
      | "EMAIL_TAKEN"
      | "NOT_FOUND"
      | "FORBIDDEN_TARGET"
      | "FORBIDDEN_ROLE"
      | "ALREADY_DISABLED",
  ) {
    super(message);
    this.name = "ManagedUserError";
  }
}

const personNameSchema = z
  .string({ error: "Ce champ est requis." })
  .transform(normalizePersonName)
  .pipe(
    z
      .string()
      .min(1, "Ce champ est requis.")
      .max(80, "Ce champ ne peut pas dépasser 80 caractères.")
      .regex(
        /^[\p{L}\p{M} .'-]+$/u,
        "Utilisez uniquement des lettres, espaces, apostrophes ou tirets.",
      ),
  );

export const createManagedUserSchema = z
  .object({
    email: z
      .string({ error: "L'adresse e-mail est requise." })
      .trim()
      .min(1, "L'adresse e-mail est requise.")
      .email("Entrez une adresse e-mail valide.")
      .transform(normalizeEmail),
    firstName: personNameSchema,
    lastName: personNameSchema,
    password: z.string({ error: "Le mot de passe est requis." }),
    role: z.enum(managedAccountKinds),
  })
  .superRefine((data, context) => {
    const issues = evaluatePasswordStrength(data.password, {
      email: data.email,
      firstName: data.firstName,
      lastName: data.lastName,
    });
    for (const issue of issues) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: issue.message,
        path: ["password"],
      });
    }
  });

export type CreateManagedUserInput = z.infer<typeof createManagedUserSchema>;

export type ManagedUserSummary = {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  role: UserRole;
  accountType: AccountType;
  staffRole: StaffRole | null;
  status: UserStatus;
  mfaEnabled: boolean;
  createdAt: Date;
  lastLoginAt: Date | null;
};

export async function listManagedUsers(): Promise<ManagedUserSummary[]> {
  return prisma.user.findMany({
    orderBy: [{ role: "asc" }, { email: "asc" }],
    select: {
      id: true,
      email: true,
      firstName: true,
      lastName: true,
      role: true,
      accountType: true,
      staffRole: true,
      status: true,
      mfaEnabled: true,
      createdAt: true,
      lastLoginAt: true,
    },
  });
}

export async function createManagedUser(
  actorRole: UserRole,
  input: CreateManagedUserInput,
): Promise<ManagedUserSummary> {
  // Here, not in the callers: the form and the API share the rule.
  if (!canAssignStaffRole(actorRole, null, accountFieldsFor(input.role).staffRole)) {
    throw new ManagedUserError("Seul un SUPER_ADMIN peut créer un compte STAFF_MANAGER.", "FORBIDDEN_ROLE");
  }
  const passwordHash = await hashPassword(input.password);
  try {
    return await prisma.user.create({
      data: {
        email: input.email,
        firstName: input.firstName,
        lastName: input.lastName,
        passwordHash,
        ...accountFieldsFor(input.role),
        status: "ACTIVE",
        mfaEnabled: false,
        // The administrator knows this password: the holder replaces it first (T105).
        passwordChangeRequired: true,
      },
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        role: true,
        accountType: true,
        staffRole: true,
        status: true,
        mfaEnabled: true,
        createdAt: true,
        lastLoginAt: true,
      },
    });
  } catch (error) {
    if (
      error &&
      typeof error === "object" &&
      "code" in error &&
      (error as { code?: string }).code === "P2002"
    ) {
      throw new ManagedUserError("Cet e-mail est déjà utilisé.", "EMAIL_TAKEN");
    }
    throw error;
  }
}

export async function disableManagedUser(userId: string): Promise<ManagedUserSummary> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      email: true,
      firstName: true,
      lastName: true,
      role: true,
      accountType: true,
      staffRole: true,
      status: true,
      mfaEnabled: true,
      createdAt: true,
      lastLoginAt: true,
    },
  });

  if (!user) {
    throw new ManagedUserError("Utilisateur introuvable.", "NOT_FOUND");
  }
  if (user.role === "SUPER_ADMIN") {
    throw new ManagedUserError(
      "Un compte SUPER_ADMIN ne peut pas être désactivé ici.",
      "FORBIDDEN_TARGET",
    );
  }
  if (user.status === "DISABLED") {
    throw new ManagedUserError("Compte déjà désactivé.", "ALREADY_DISABLED");
  }

  return prisma.user.update({
    where: { id: userId },
    data: { status: "DISABLED", sessionVersion: { increment: 1 } },
    select: {
      id: true,
      email: true,
      firstName: true,
      lastName: true,
      role: true,
      accountType: true,
      staffRole: true,
      status: true,
      mfaEnabled: true,
      createdAt: true,
      lastLoginAt: true,
    },
  });
}

/** Grants, changes or removes the workspace role of an existing team account. */
export async function setStaffRole(
  actorRole: UserRole,
  userId: string,
  next: StaffRole | null,
): Promise<{ id: string; previous: StaffRole | null }> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, accountType: true, staffRole: true },
  });
  if (!user) {
    throw new ManagedUserError("Utilisateur introuvable.", "NOT_FOUND");
  }
  if (user.accountType !== "STAFF") {
    throw new ManagedUserError("Un compte client ne peut pas recevoir de rôle d'équipe.", "FORBIDDEN_TARGET");
  }
  if (!canAssignStaffRole(actorRole, user.staffRole, next)) {
    throw new ManagedUserError("Seul un SUPER_ADMIN attribue ou retire le rôle STAFF_MANAGER.", "FORBIDDEN_ROLE");
  }
  // The previous role is part of the condition: a concurrent change is not overwritten.
  const updated = await prisma.user.updateMany({
    where: { id: userId, staffRole: user.staffRole },
    data: { staffRole: next },
  });
  if (updated.count !== 1) {
    throw new ManagedUserError("Le rôle vient d'être modifié. Rechargez la page.", "FORBIDDEN_TARGET");
  }
  return { id: user.id, previous: user.staffRole };
}
