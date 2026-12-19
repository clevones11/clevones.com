import { readFileSync } from "node:fs";

import type { Browser, BrowserContext } from "@playwright/test";
import { decodeJwt, SignJWT, type JWTPayload } from "jose";

import { completeEnrollment, loginE2eAdmin, requireE2eDatabase } from "./admin-login";
import { E2E_ORIGIN, E2E_SPLIT_MAIN_ORIGIN, E2E_SPLIT_WORKSPACE_HOST } from "./env";
import { E2E_ADMIN_PASSWORD } from "./fixture";
import { captureSafeEvidence } from "./safe-screenshot";
import { createE2eAccount, totpCode, waitMsUntilSafeTotpWindow } from "./seed";
import { expect, test, type Page } from "./test";

const CHOSEN_PASSWORD = "Equipe-Choisi-2026!qR";

type Person = { page: Page; context: BrowserContext; secret: string; email: string };

async function createAccount(admin: Page, email: string, firstName: string, role: string) {
  await admin.goto("/admin/users");
  const form = admin.locator("form").filter({ has: admin.getByRole("button", { name: "Créer", exact: true }) });
  await form.locator('input[name="email"]').fill(email);
  await form.locator('input[name="firstName"]').fill(firstName);
  await form.locator('input[name="lastName"]').fill("Fixture");
  await form.locator('input[name="password"]').fill(E2E_ADMIN_PASSWORD);
  await form.locator('select[name="role"]').selectOption(role);
  await form.getByRole("button", { name: "Créer", exact: true }).click();
  await expect(admin.getByText(`Compte ${email} créé.`)).toBeVisible();
}

async function submitPassword(page: Page, email: string) {
  await page.goto("/workspace");
  await expect(page).toHaveURL(/\/workspace\/login\?callbackUrl=/);
  await page.locator("#email").fill(email);
  await page.locator("#password").fill(E2E_ADMIN_PASSWORD);
  await page.getByRole("button", { name: "Se connecter" }).click();
}

/** First login of a new account: the MFA enrollment cannot be skipped. */
async function firstLogin(browser: Browser, email: string): Promise<Person> {
  const context = await browser.newContext({ baseURL: E2E_ORIGIN });
  const page = await context.newPage();
  await submitPassword(page, email);
  await expect(page).toHaveURL(/\/workspace\/login\/mfa\/setup/);
  // No session before the second factor.
  await page.goto("/workspace/reports");
  await expect(page).toHaveURL(/\/workspace\/login\?/);
  await page.goto("/workspace/login/mfa/setup");
  await page.getByRole("button", { name: "Configurer la MFA" }).click();
  const secret = await completeEnrollment(page);
  await page.getByRole("link", { name: /enregistré mes codes/ }).click();
  // Account created by the console: own password first, nothing else before (T105).
  await expect(page).toHaveURL(/\/workspace\/password$/);
  await page.goto("/workspace/reports");
  await expect(page).toHaveURL(/\/workspace\/password$/);
  await page.locator("#currentPassword").fill(E2E_ADMIN_PASSWORD);
  await page.locator("#newPassword").fill(CHOSEN_PASSWORD);
  await page.locator("#confirmPassword").fill(CHOSEN_PASSWORD);
  await page.getByRole("button", { name: "Enregistrer mon mot de passe" }).click();
  await expect(page.getByRole("heading", { name: /^Bonjour/ })).toBeVisible();
  return { page, context, secret, email };
}

/** Same signed session, with a second factor verified 11 minutes ago. */
async function ageStepUp({ page, context }: Person) {
  const cookie = (await context.cookies()).find((item) => item.name.endsWith("staff_session"))!;
  expect(cookie.name).toBe("__Host-staff_session");
  expect(cookie.domain).toBe("localhost");
  const claims = decodeJwt(cookie.value) as JWTPayload & { mfa_at: number };
  const { authSecret } = JSON.parse(readFileSync("tests/e2e/.runtime-state.json", "utf8")) as { authSecret: string };
  const value = await new SignJWT({ ...claims, mfa_at: claims.mfa_at - 11 * 60 })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .sign(new TextEncoder().encode(authSecret));
  const cdp = await context.newCDPSession(page);
  const result = await cdp.send("Network.setCookie", {
    name: cookie.name,
    value,
    url: E2E_ORIGIN,
    path: "/",
    secure: true,
    httpOnly: true,
    sameSite: "Strict",
  });
  expect(result.success).toBe(true);
}

async function capture(page: Page, project: string, name: string) {
  if (project !== "desktop") {
    return;
  }
  for (const width of [375, 1280]) {
    await page.setViewportSize({ width, height: 812 });
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow, `${name} at ${width}px`).toBeLessThanOrEqual(0);
    await captureSafeEvidence(page, `workspace-${name}-${width}.png`);
  }
}

test("a report goes from the member to the direction and back", async ({ page, browser }, testInfo) => {
  test.setTimeout(240_000);
  if (!process.env.CI) {
    try {
      requireE2eDatabase();
    } catch {
      test.skip(true, "Loopback e2e PostgreSQL is required.");
    }
  }
  const project = testInfo.project.name;
  const run = `${project}-${Date.now()}`;
  const emails = {
    ana: `ana.${run}@example.test`,
    ben: `ben.${run}@example.test`,
    chief: `chief.${run}@example.test`,
  };

  const admin = await loginE2eAdmin(page, "SUPER_ADMIN");
  await createAccount(page, emails.ana, "Ana", "STAFF_MEMBER");
  await createAccount(page, emails.ben, "Ben", "STAFF_MEMBER");
  await createAccount(page, emails.chief, "Chief", "STAFF_MANAGER");

  // The console session opens nothing here, and an admin without a role cannot sign in.
  await submitPassword(page, admin.email);
  await expect(page.getByRole("alert").filter({ hasText: "Identifiants incorrects" })).toBeVisible();

  const ana = await firstLogin(browser, emails.ana);
  await ana.page.getByRole("link", { name: "Commencer" }).first().click();
  await expect(ana.page.getByRole("heading", { name: "Nouveau rapport" })).toBeVisible();
  await ana.page.getByLabel("Activités réalisées").fill("Visites de fixture e2e.");
  await ana.page.getByLabel("Résultats").fill("Deux réponses positives.");
  await ana.page.getByLabel("Prospects contactés").fill("7");
  await ana.page.getByLabel("Devis envoyés").fill("2");
  await capture(ana.page, project, "formulaire");
  // Refused without a description; what was typed stays on the form.
  await ana.page.getByLabel("Activités réalisées").fill("");
  await ana.page.getByRole("button", { name: "Envoyer à la direction" }).click();
  await expect(ana.page.getByText("Décrivez vos activités avant d'envoyer le rapport.")).toBeVisible();
  await expect(ana.page.getByLabel("Résultats")).toHaveValue("Deux réponses positives.");
  await ana.page.getByLabel("Activités réalisées").fill("Visites de fixture e2e.");
  await ana.page.getByRole("button", { name: "Enregistrer le brouillon" }).click();
  await expect(ana.page.getByText("Brouillon enregistré.")).toBeVisible();
  await ana.page.getByRole("button", { name: "Envoyer à la direction" }).click();
  await expect(ana.page).toHaveURL(/\/workspace\/reports\/[a-z0-9]+$/);
  await expect(ana.page.getByText("Envoyé", { exact: true })).toBeVisible();
  const reportUrl = ana.page.url();
  // Sent: the edit page sends back to the read-only report.
  await ana.page.goto(`${reportUrl}/edit`);
  await expect(ana.page).toHaveURL(reportUrl);
  expect((await ana.page.goto("/workspace/dashboard"))!.status()).toBe(403);

  // Another member: 403 on the report, nothing in the list, no export.
  const ben = await firstLogin(browser, emails.ben);
  for (const url of [reportUrl, `${reportUrl}/edit`, `${E2E_ORIGIN}/workspace/reports/unknown-report`]) {
    const response = await ben.page.goto(url);
    expect(response!.status(), url).toBe(403);
    await expect(ben.page.getByRole("heading", { name: "Accès refusé" })).toBeVisible();
    await expect(ben.page.getByText("Visites de fixture e2e.")).toHaveCount(0);
  }
  await ben.page.goto("/workspace/reports");
  await expect(ben.page.getByText("Aucun rapport pour ces critères.")).toBeVisible();
  const exportAs = (person: Person, origin = E2E_ORIGIN) =>
    person.page.request.post("/api/workspace/export", { form: { kind: "reports" }, headers: { origin }, maxRedirects: 0 });
  expect((await exportAs(ben)).status()).toBe(403);
  expect((await page.request.post("/api/workspace/export", { form: { kind: "reports" }, headers: { origin: E2E_ORIGIN } })).status()).toBe(401);

  // Direction: sees the report, asks for a correction.
  const chief = await firstLogin(browser, emails.chief);
  await chief.page.goto("/workspace/reports?status=SUBMITTED");
  await capture(chief.page, project, "liste");
  await chief.page.goto(reportUrl);
  await expect(chief.page.getByText("Visites de fixture e2e.")).toBeVisible();
  await chief.page.getByRole("button", { name: "Demander une correction" }).click();
  await expect(chief.page.getByText("Écrivez un commentaire.")).toBeVisible();
  await chief.page.getByLabel("Commentaire", { exact: true }).fill("Ajoutez les prochaines étapes.");
  await chief.page.getByRole("button", { name: "Demander une correction" }).click();
  await expect(chief.page.getByText("Correction demandée", { exact: true })).toBeVisible();

  await ana.page.goto("/workspace");
  await ana.page.getByRole("link", { name: "Continuer" }).first().click();
  await expect(ana.page.getByText("Ajoutez les prochaines étapes.")).toBeVisible();
  await ana.page.getByLabel("Prochaines étapes").fill("Relancer les prospects.");
  await ana.page.getByRole("button", { name: "Envoyer à la direction" }).click();
  await expect(ana.page.getByText("Envoyé", { exact: true })).toBeVisible();

  await chief.page.goto(reportUrl);
  await chief.page.getByRole("button", { name: "Valider le rapport" }).click();
  await expect(chief.page.getByText("Validé", { exact: true })).toBeVisible();

  // Targets, then the dashboard compares them with the report.
  await chief.page.goto("/workspace/settings");
  await chief.page.getByLabel("Prospects contactés").fill("20");
  await chief.page.getByRole("button", { name: "Enregistrer les objectifs" }).click();
  await expect(chief.page.getByText("Enregistré.")).toBeVisible();
  await chief.page.goto("/workspace/dashboard");
  const row = chief.page.getByRole("row").filter({ has: chief.page.getByRole("rowheader", { name: "Prospects contactés" }) });
  await expect(row).toContainText("20");
  await expect(row).toContainText("%");
  await expect(chief.page.getByTestId("missing-reports")).toContainText("Ben Fixture");
  await capture(chief.page, project, "tableau-de-bord");

  // Export: foreign origin refused, stale step-up sent to the MFA page, fresh one allowed.
  expect((await exportAs(chief, "https://evil.example")).status()).toBe(403);
  await ageStepUp(chief);
  const stale = await exportAs(chief);
  expect(stale.status()).toBe(303);
  expect(stale.headers().location).toMatch(/^\/workspace\/step-up\?next=/);
  await chief.page.goto("/workspace/reports");
  await chief.page.getByRole("button", { name: "Exporter les rapports" }).click();
  await expect(chief.page).toHaveURL(/\/workspace\/step-up/);
  await chief.page.waitForTimeout(waitMsUntilSafeTotpWindow());
  // The enrollment code may still be in its window: the next step is never a replay.
  await chief.page.locator("#code").fill(totpCode(chief.secret, 1));
  await chief.page.getByRole("button", { name: "Confirmer" }).click();
  await expect(chief.page).toHaveURL(/\/workspace\/reports/);
  const [download] = await Promise.all([
    chief.page.waitForEvent("download"),
    chief.page.getByRole("button", { name: "Exporter les rapports" }).click(),
  ]);
  expect(download.suggestedFilename()).toMatch(/^rapports-.*\.csv$/);
  expect(readFileSync((await download.path())!, "utf8")).toContain("Visites de fixture e2e.");

  // English on request.
  await ana.page.goto("/workspace/reports");
  await ana.page.getByRole("button", { name: "English" }).click();
  await expect(ana.page.getByRole("heading", { name: "My reports" })).toBeVisible();
  await expect(ana.page.locator("html")).toHaveAttribute("lang", "en");

  // A removed role closes the open session at once.
  const item = page.getByRole("listitem").filter({ hasText: emails.ana });
  await page.goto("/admin/users");
  await item.getByLabel("Rôle dans l'espace équipe").selectOption("");
  await item.getByRole("button", { name: "Enregistrer" }).click();
  await expect(item.getByText("Rôle enregistré.")).toBeVisible();
  await ana.page.goto("/workspace/reports");
  await expect(ana.page).toHaveURL(/\/workspace\/login/);

  for (const person of [ana, ben, chief]) {
    await person.context.close();
  }
});

test("a technical admin cannot create a direction account, by form or API", async ({ page }) => {
  if (!process.env.CI) {
    try {
      requireE2eDatabase();
    } catch {
      test.skip(true, "Loopback e2e PostgreSQL is required.");
    }
  }
  await loginE2eAdmin(page, "ADMIN");
  const create = (role: string) =>
    page.request.post("/api/admin/users", {
      headers: { origin: E2E_ORIGIN },
      data: {
        email: `api.${role.toLowerCase()}.${Date.now()}@example.test`,
        firstName: "Api",
        lastName: "Fixture",
        password: E2E_ADMIN_PASSWORD,
        role,
      },
    });
  expect((await create("STAFF_MANAGER")).status()).toBe(403);
  expect((await create("STAFF_MEMBER")).status()).toBe(200);
});

test("the only public link is the footer entry", async ({ page }) => {
  for (const [path, label] of [["/", "Espace équipe"], ["/en", "Team workspace"]] as const) {
    await page.goto(path);
    await expect(page.locator('a[href*="/workspace"]')).toHaveCount(1);
    await expect(page.locator("footer").getByRole("link", { name: label })).toHaveAttribute("href", "/workspace");
  }
  expect(await (await page.request.get("/sitemap.xml")).text()).not.toContain("workspace");
  const login = await page.request.get("/workspace/login");
  expect(login.headers()["cache-control"]).toContain("no-store");
  expect(await login.text()).toMatch(/<meta name="robots" content="noindex/);
});

test("with WORKSPACE_HOST, the workspace lives on its own host with its own cookies", async ({ page }) => {
  if (!process.env.CI) {
    try {
      requireE2eDatabase();
    } catch {
      test.skip(true, "Loopback e2e PostgreSQL is required.");
    }
  }
  const team = `http://${E2E_SPLIT_WORKSPACE_HOST}`;
  const account = await createE2eAccount(requireE2eDatabase(), "STAFF_MEMBER");

  await page.goto(`${E2E_SPLIT_MAIN_ORIGIN}/`);
  await page.locator("footer").getByRole("link", { name: "Espace équipe" }).click();
  await expect(page).toHaveURL(`${team}/workspace/login?callbackUrl=%2Fworkspace`);
  // Public pages, console and portal do not exist on this host.
  for (const path of ["/contact", "/en", "/admin/login", "/sign-in"]) {
    expect((await page.goto(`${team}${path}`))!.status(), path).toBe(404);
  }

  await page.goto(`${E2E_SPLIT_MAIN_ORIGIN}/workspace/reports`);
  await expect(page).toHaveURL(`${team}/workspace/login?callbackUrl=%2Fworkspace%2Freports`);
  await page.locator("#email").fill(account.email);
  await page.locator("#password").fill(account.password);
  await page.getByRole("button", { name: "Se connecter" }).click();
  await page.getByRole("button", { name: "Configurer la MFA" }).click();
  await completeEnrollment(page);
  await page.getByRole("link", { name: /enregistré mes codes/ }).click();
  await expect(page).toHaveURL(`${team}/workspace/reports`);
  await expect(page.getByRole("heading", { name: "Mes rapports" })).toBeVisible();

  const names = async (origin: string) => (await page.context().cookies(origin)).map((cookie) => cookie.name);
  expect(await names(team)).toContain("__Host-staff_session");
  expect(await names(E2E_SPLIT_MAIN_ORIGIN)).not.toContain("__Host-staff_session");
});
