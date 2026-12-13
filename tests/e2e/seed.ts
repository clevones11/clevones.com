import { randomBytes } from "node:crypto";

import { PrismaClient } from "@prisma/client";
import * as OTPAuth from "otpauth";

import { hashPassword } from "@/lib/auth/password";

import {
  E2E_ADMIN_FIRST_NAME,
  E2E_ADMIN_LAST_NAME,
  E2E_ADMIN_PASSWORD,
  E2E_USER_EMAIL,
  E2E_USER_FIRST_NAME,
  E2E_USER_ID,
  E2E_USER_LAST_NAME,
  E2E_USER_PASSWORD,
} from "./fixture";

const PERIOD_MS = 30_000;

/**
 * Real TOTP code for a secret shown by the application. `stepOffset: 1` is
 * the next 30 s step (accepted by the server's ±1 window): it lets a test
 * log in right after enrollment without disabling the anti-replay rule.
 */
export function totpCode(secretBase32: string, stepOffset = 0, at = Date.now()): string {
  return new OTPAuth.TOTP({
    algorithm: "SHA1",
    digits: 6,
    period: 30,
    secret: OTPAuth.Secret.fromBase32(secretBase32),
  }).generate({ timestamp: at + stepOffset * PERIOD_MS });
}

export function waitMsUntilSafeTotpWindow(at = Date.now(), minRemainingMs = 4000): number {
  const remaining = PERIOD_MS - (at % PERIOD_MS);
  return remaining < minRemainingMs ? remaining + 50 : 0;
}

async function withDb<T>(databaseUrl: string, run: (prisma: PrismaClient) => Promise<T>): Promise<T> {
  const prisma = new PrismaClient({ datasources: { db: { url: databaseUrl } } });
  try {
    return await run(prisma);
  } finally {
    await prisma.$disconnect();
  }
}

export type E2eAccount = { id: string; email: string; password: string };

/** Password-only account: MFA is always enrolled through the interface. */
export async function createE2eAccount(
  databaseUrl: string,
  kind: "SUPER_ADMIN" | "ADMIN" | "USER" | "STAFF_MEMBER",
): Promise<E2eAccount> {
  const email = `e2e.${kind.toLowerCase().replace("_", "-")}.${randomBytes(6).toString("hex")}@example.test`;
  const password = E2E_ADMIN_PASSWORD;
  const passwordHash = await hashPassword(password);
  const user = await withDb(databaseUrl, (prisma) =>
    prisma.user.create({
      data: {
        email,
        passwordHash,
        firstName: E2E_ADMIN_FIRST_NAME,
        lastName: E2E_ADMIN_LAST_NAME,
        role: kind === "STAFF_MEMBER" ? "USER" : kind,
        accountType: kind === "USER" ? "EXTERNAL" : "STAFF",
        staffRole: kind === "STAFF_MEMBER" ? kind : null,
        status: "ACTIVE",
      },
    }),
  );
  return { id: user.id, email, password };
}

/** Portal fixture account, without MFA (optional for clients). */
export async function seedE2ePortalUser(databaseUrl: string): Promise<void> {
  const data = {
    email: E2E_USER_EMAIL,
    passwordHash: await hashPassword(E2E_USER_PASSWORD),
    firstName: E2E_USER_FIRST_NAME,
    lastName: E2E_USER_LAST_NAME,
    role: "USER" as const,
    status: "ACTIVE" as const,
  };
  await withDb(databaseUrl, (prisma) =>
    prisma.user.upsert({ where: { id: E2E_USER_ID }, update: data, create: { id: E2E_USER_ID, ...data } }),
  );
}
