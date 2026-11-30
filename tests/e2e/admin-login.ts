import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { expect, type Page } from "@playwright/test";

import { createE2eAccount, totpCode, waitMsUntilSafeTotpWindow, type E2eAccount } from "./seed";

type RuntimeState = {
  dbReady?: boolean;
  databaseUrl?: string;
};

export function readE2eRuntimeState(): RuntimeState {
  const path = join(process.cwd(), "tests/e2e/.runtime-state.json");
  if (!existsSync(path)) {
    return {};
  }
  return JSON.parse(readFileSync(path, "utf8")) as RuntimeState;
}

export function requireE2eDatabase(): string {
  const state = readE2eRuntimeState();
  const dbReady = state.dbReady === true && typeof state.databaseUrl === "string";
  if (!dbReady) {
    throw new Error("e2e PostgreSQL is not ready");
  }
  return state.databaseUrl as string;
}

export async function submitAdminPassword(page: Page, account: E2eAccount): Promise<void> {
  await page.goto("/admin/login");
  await page.locator('input[name="email"]').fill(account.email);
  await page.locator('input[name="password"]').fill(account.password);
  await Promise.all([
    page.waitForURL(/\/admin\/login\/mfa/),
    page.getByRole("button", { name: "Sign in" }).click(),
  ]);
}

/** Reads the key shown on screen and confirms it with a real TOTP code. */
export async function completeEnrollment(page: Page): Promise<string> {
  const secret = (await page.getByTestId("mfa-manual-key").innerText()).trim();
  const waitMs = waitMsUntilSafeTotpWindow();
  if (waitMs > 0) {
    await page.waitForTimeout(waitMs);
  }
  await page.locator("#code").fill(totpCode(secret));
  await page.getByRole("button", { name: "Activer la MFA" }).click();
  await expect(page.getByRole("heading", { name: "Codes de récupération" })).toBeVisible();
  return secret;
}

/**
 * Fresh password-only admin, then the real forced enrollment. Each test gets
 * its own account, so no anti-replay state is ever reset.
 */
export async function loginE2eAdmin(
  page: Page,
  role: "SUPER_ADMIN" | "ADMIN" = "SUPER_ADMIN",
): Promise<E2eAccount & { secret: string }> {
  const account = await createE2eAccount(requireE2eDatabase(), role);
  await submitAdminPassword(page, account);
  await expect(page).toHaveURL(/\/admin\/login\/mfa\/setup/);
  await page.getByRole("button", { name: "Configurer la MFA" }).click();
  const secret = await completeEnrollment(page);
  await page.getByRole("link", { name: /enregistré mes codes/ }).click();
  await page.waitForURL(/\/admin\/dashboard/);
  await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();
  return { ...account, secret };
}
