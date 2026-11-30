import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { decodeJwt, SignJWT, type JWTPayload } from "jose";

import {
  completeEnrollment,
  loginE2eAdmin,
  requireE2eDatabase,
  submitAdminPassword,
} from "./admin-login";
import { E2E_AUTH_SECRET, E2E_ORIGIN } from "./env";
import { captureSafeEvidence } from "./safe-screenshot";
import { createE2eAccount, totpCode } from "./seed";
import { test, expect } from "./test";

test.describe.configure({ mode: "serial" });

type RuntimeState = {
  dbReady?: boolean;
  databaseUrl?: string;
};

function readRuntimeState(): RuntimeState {
  const path = join(process.cwd(), "tests/e2e/.runtime-state.json");
  if (!existsSync(path)) {
    return {};
  }
  return JSON.parse(readFileSync(path, "utf8")) as RuntimeState;
}

test("captures safe admin login and MFA screens", async ({ page }, testInfo) => {
  const project = testInfo.project.name;

  await page.goto("/admin/dashboard");
  await expect(page).toHaveURL(/\/admin\/login/);
  await expect(page.getByRole("heading", { name: "Admin login" })).toBeVisible();
  await expect(page.locator('input[name="password"]')).toHaveValue("");
  await captureSafeEvidence(page, `${project}-login.png`);

  await page.goto("/admin/login/mfa");
  await expect(page.getByRole("heading", { name: "Vérification MFA" })).toBeVisible();
  await expect(
    page.getByRole("alert").filter({ hasText: "expiré" }),
  ).toBeVisible();
  await captureSafeEvidence(page, `${project}-mfa.png`);
});

test.describe("mandatory admin MFA", () => {
  test.beforeEach(() => {
    const state = readRuntimeState();
    const dbReady = state.dbReady === true && typeof state.databaseUrl === "string";
    if (process.env.CI) {
      expect(dbReady, "CI PostgreSQL service must be reachable for MFA e2e").toBe(true);
    } else {
      test.skip(!dbReady, "Loopback e2e PostgreSQL is required.");
    }
  });

  test("an admin without MFA is forced to enroll and gets no console before", async ({ page }, testInfo) => {
    const account = await createE2eAccount(requireE2eDatabase(), "ADMIN");
    await submitAdminPassword(page, account);
    await expect(page).toHaveURL(/\/admin\/login\/mfa\/setup/);
    await captureSafeEvidence(page, `${testInfo.project.name}-mfa-forced-enrollment.png`);

    const names = (await page.context().cookies()).map((cookie) => cookie.name);
    expect(names.some((name) => name.endsWith("admin_session"))).toBe(false);
    for (const path of ["/admin/dashboard", "/admin/users", "/admin/security/step-up"]) {
      await page.goto(path);
      await expect(page).toHaveURL(/\/admin\/login\/mfa\/setup/);
    }
    expect((await page.request.get("/api/admin/users")).status()).toBe(401);

    await page.getByRole("button", { name: "Configurer la MFA" }).click();
    await page.getByTestId("mfa-manual-key").waitFor();
    await page.locator("#code").fill("000000");
    await page.getByRole("button", { name: "Activer la MFA" }).click();
    await expect(page.getByText(/Code incorrect/)).toBeVisible();
    await completeEnrollment(page);
    await page.getByRole("link", { name: /enregistré mes codes/ }).click();
    await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();
  });

  test("an enrolled admin gets a challenge, a replayed code is refused", async ({ page }, testInfo) => {
    const project = testInfo.project.name;
    const admin = await loginE2eAdmin(page);
    await expect(page.getByText("Super-administrateur")).toBeVisible();
    await page.context().clearCookies();

    await submitAdminPassword(page, admin);
    await expect(page.getByRole("heading", { name: "Vérification MFA" })).toBeVisible();
    await captureSafeEvidence(page, `${project}-mfa-challenge.png`);
    await page.goto("/admin/dashboard");
    await expect(page).toHaveURL(/\/admin\/login\/mfa$/);

    await page.locator("#code").fill("000000");
    await page.getByRole("button", { name: "Vérifier" }).click();
    await expect(page.getByText(/Code incorrect/)).toBeVisible();

    const code = totpCode(admin.secret, 1);
    await page.locator("#code").fill(code);
    await Promise.all([
      page.waitForURL(/\/admin\/dashboard/),
      page.getByRole("button", { name: "Vérifier" }).click(),
    ]);
    await captureSafeEvidence(page, `${project}-dashboard.png`);

    await page.context().clearCookies();
    await submitAdminPassword(page, admin);
    await page.locator("#code").fill(code);
    await page.getByRole("button", { name: "Vérifier" }).click();
    await expect(page.getByText(/Code incorrect/)).toBeVisible();
  });

  test("a step-up older than 10 minutes is refused, then renewed", async ({ page }) => {
    const admin = await loginE2eAdmin(page);
    const post = () =>
      page.request.post("/api/admin/users", {
        headers: { origin: E2E_ORIGIN },
        data: {
          email: `stepup.${Date.now()}@example.test`,
          firstName: "Step",
          lastName: "Up",
          password: "PortalAccess!2026xY",
          role: "USER",
        },
      });
    expect((await post()).ok()).toBe(true);

    // Same signed session, 11 minutes later: only `mfa_at` is older.
    const cookie = (await page.context().cookies()).find((item) => item.name.endsWith("admin_session"))!;
    const claims = decodeJwt(cookie.value) as JWTPayload & { mfa_at: number };
    const aged = await new SignJWT({ ...claims, mfa_at: claims.mfa_at - 11 * 60 })
      .setProtectedHeader({ alg: "HS256", typ: "JWT" })
      .sign(new TextEncoder().encode(E2E_AUTH_SECRET));
    await page.context().addCookies([{ ...cookie, value: aged }]);
    const refused = await post();
    expect(refused.status()).toBe(403);
    expect(await refused.json()).toMatchObject({ code: "STEP_UP_REQUIRED" });

    await page.goto("/admin/security/step-up?next=/admin/users");
    await page.locator("#code").fill(totpCode(admin.secret, 1));
    await Promise.all([
      page.waitForURL((url) => url.pathname === "/admin/users"),
      page.getByRole("button", { name: "Confirmer" }).click(),
    ]);
    expect((await post()).ok()).toBe(true);
  });

  test("portal MFA is optional, then enforced at login once enabled", async ({ page }, testInfo) => {
    const user = await createE2eAccount(requireE2eDatabase(), "USER");
    const signIn = async () => {
      await page.goto("/sign-in");
      await page.locator('input[name="email"]').fill(user.email);
      await page.locator('input[name="password"]').fill(user.password);
      await page.getByRole("button", { name: "Sign in" }).click();
    };
    await signIn();
    await expect(page.getByRole("link", { name: /activez la double authentification/ })).toBeVisible();

    await page.goto("/portal/security");
    await page.locator("#password").fill(user.password);
    await page.getByRole("button", { name: "Configurer la MFA" }).click();
    const secret = await completeEnrollment(page);
    await page.getByRole("link", { name: /enregistré mes codes/ }).click();
    await expect(page.getByRole("heading", { name: "Portail documents" })).toBeVisible();
    await expect(page.getByRole("link", { name: /activez la double/ })).toHaveCount(0);

    await page.context().clearCookies();
    await signIn();
    await expect(page).toHaveURL(/\/sign-in\/mfa/);
    await captureSafeEvidence(page, `${testInfo.project.name}-portal-mfa.png`);
    await page.goto("/portal");
    await expect(page).toHaveURL(/\/sign-in/);
    await page.goto("/sign-in/mfa");
    await page.locator("#code").fill(totpCode(secret, 1));
    await page.getByRole("button", { name: "Vérifier" }).click();
    await expect(page.getByRole("heading", { name: "Portail documents" })).toBeVisible();
  });
});
