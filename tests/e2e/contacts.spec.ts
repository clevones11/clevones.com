import { readFileSync } from "node:fs";

import { decodeJwt, SignJWT, type JWTPayload } from "jose";

import { loginE2eAdmin, requireE2eDatabase } from "./admin-login";
import { E2E_ORIGIN } from "./env";
import { captureSafeEvidence } from "./safe-screenshot";
import { expect, test } from "./test";

test("a submitted request reaches /admin/contacts and can be handled", async ({ page }, testInfo) => {
  const project = testInfo.project.name;
  if (!process.env.CI) {
    try {
      requireE2eDatabase();
    } catch {
      test.skip(true, "Loopback e2e PostgreSQL is required.");
    }
  }
  const organization = `E2E Contact ${project} ${Date.now()}`;

  expect((await page.request.post("/api/admin/contacts/export", { headers: { origin: E2E_ORIGIN } })).status()).toBe(401);

  await page.setExtraHTTPHeaders({ "x-forwarded-for": `198.51.100.${project === "mobile" ? 150 : 140}` });
  // Offer preselected from the « Applications web sur mesure » page link.
  await page.goto("/collaboration?intent=product&offer=custom-web-app");
  const form = page.getByTestId("product-inquiry-form");
  await expect(form.locator('select[name="product"]')).toHaveValue("custom-web-app");
  await form.locator('input[name="organizationName"]').fill(organization);
  await form.locator('input[name="contactPerson"]').fill("E2E Contact");
  await form.locator('input[name="professionalEmail"]').fill("e2e.contact@example.test");
  await form.locator('textarea[name="need"]').fill("Besoin fixture e2e, jamais une donnée de production.");
  await form.locator('input[name="privacyConsent"]').check();
  await form.getByRole("button", { name: "Envoyer ma demande" }).click();
  await expect(page.getByRole("status")).toContainText("Demande reçue");

  // ADMIN is enough; the e-mail provider of this suite never delivers.
  await loginE2eAdmin(page, "ADMIN");
  await page.goto("/admin/contacts?intent=product&status=NEW");
  const link = page.getByRole("link", { name: organization });
  await expect(link).toBeVisible();
  await captureSafeEvidence(page, `${project}-admin-contacts.png`);
  await page.goto("/admin/contacts?intent=product&offer=custom-web-app");
  await expect(page.getByRole("link", { name: organization })).toBeVisible();
  await expect(page.getByText("Application web sur mesure").first()).toBeVisible();
  await page.goto("/admin/contacts?offer=clevone-dms");
  await expect(page.getByRole("link", { name: organization })).toHaveCount(0);
  await page.goto("/admin/contacts?intent=eligibility");
  await expect(page.getByRole("link", { name: organization })).toHaveCount(0);

  await page.goto("/admin/contacts");
  await link.click();
  await expect(page.getByText("Besoin fixture e2e, jamais une donnée de production.")).toBeVisible();
  await page.getByLabel("Nouveau statut").selectOption("IN_PROGRESS");
  await page.getByRole("button", { name: "Enregistrer le statut" }).click();
  await expect(page.getByText("Statut enregistré.")).toBeVisible();
  const detailUrl = page.url();

  await page.goto("/admin/contacts?status=IN_PROGRESS");
  await expect(link).toBeVisible();
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Exporter en CSV" }).click(),
  ]);
  expect(download.suggestedFilename()).toMatch(/^contacts-.*\.csv$/);

  // Same signed session 11 minutes later: export and deletion are refused.
  const cookie = (await page.context().cookies()).find((item) => item.name.endsWith("admin_session"))!;
  const claims = decodeJwt(cookie.value) as JWTPayload & { mfa_at: number };
  const { authSecret } = JSON.parse(readFileSync("tests/e2e/.runtime-state.json", "utf8")) as { authSecret: string };
  const aged = await new SignJWT({ ...claims, mfa_at: claims.mfa_at - 11 * 60 })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .sign(new TextEncoder().encode(authSecret));
  const cdp = await page.context().newCDPSession(page);
  const setSession = (value: string) =>
    cdp.send("Network.setCookie", { name: cookie.name, value, url: E2E_ORIGIN, path: "/", secure: true, httpOnly: true, sameSite: "Strict" });
  expect((await setSession(aged)).success).toBe(true);
  await page.goto("/admin/contacts");
  await page.getByRole("button", { name: "Exporter en CSV" }).click();
  await expect(page).toHaveURL(/\/admin\/security\/step-up/);
  await page.goto(detailUrl);
  await page.getByLabel(/Je confirme la suppression/).check();
  await page.getByRole("button", { name: "Supprimer la demande" }).click();
  await expect(page.getByText(/Confirmation MFA requise/)).toBeVisible();
  await setSession(cookie.value);

  await page.goto(detailUrl);
  await page.getByLabel(/Je confirme la suppression/).check();
  await page.getByRole("button", { name: "Supprimer la demande" }).click();
  await page.waitForURL((url) => url.pathname === "/admin/contacts");
  await expect(page.getByRole("link", { name: organization })).toHaveCount(0);
});
