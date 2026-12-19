// T103 : version imprimable des demandes de contact. Données fictives uniquement.
import { readFileSync } from "node:fs";

import { PrismaClient } from "@prisma/client";
import { decodeJwt, SignJWT, type JWTPayload } from "jose";

import { loginE2eAdmin, requireE2eDatabase } from "./admin-login";
import { E2E_ORIGIN } from "./env";
import { E2E_ADMIN_FIRST_NAME, E2E_ADMIN_LAST_NAME } from "./fixture";
import { expect, test } from "./test";

const PRINT = "/api/admin/contacts/print";

test("version imprimable : protections, audit et coordonnées masquées", async ({ page }, testInfo) => {
  const project = testInfo.project.name;
  if (!process.env.CI) {
    try {
      requireE2eDatabase();
    } catch {
      test.skip(true, "Loopback e2e PostgreSQL is required.");
    }
  }
  const prisma = new PrismaClient({ datasources: { db: { url: requireE2eDatabase() } } });
  const stamp = `${project}-${Date.now()}`;
  const email = `e2e.impression.${stamp}@example.test`;
  const phone = "+000 00 000 0000";
  const organization = `E2E Impression ${stamp}`;
  const contact = await prisma.contactSubmission.create({
    data: {
      intent: "product",
      locale: "fr",
      organizationName: organization,
      contactPerson: "Personne Fictive",
      professionalEmail: email,
      phone,
      details: {
        product: "cybersecurity",
        need: "Besoin fictif e2e, jamais une donnée de production.",
        location: "Ville fictive",
        estimatedUsers: "12",
        privacyConsent: true,
      },
    },
  });
  try {
    // Sans session, puis depuis une autre origine : refusé avant toute lecture.
    expect((await page.request.post(PRINT, { headers: { origin: E2E_ORIGIN }, form: { id: contact.id } })).status()).toBe(401);
    expect(
      (await page.request.post(PRINT, { headers: { origin: "https://attaquant.example" }, form: { id: contact.id } })).status(),
    ).toBe(403);

    const admin = await loginE2eAdmin(page, "ADMIN");
    const printed = () =>
      prisma.auditLog.findMany({ where: { actorId: admin.id, action: "CONTACT_PRINTED" }, orderBy: { createdAt: "asc" } });

    // Libellés français sur la fiche, plus de clés techniques.
    await page.goto(`/admin/contacts/${contact.id}`);
    for (const label of ["Besoin", "Localisation", "Utilisateurs estimés", "Consentement confidentialité"]) {
      await expect(page.locator("dt", { hasText: new RegExp(`^${label}$`) })).toBeVisible();
    }
    for (const key of ["need", "location", "estimatedUsers", "privacyConsent"]) {
      await expect(page.locator("dt", { hasText: new RegExp(`^${key}$`) })).toHaveCount(0);
    }

    // Bouton de la fiche : nouvel onglet, coordonnées masquées par défaut.
    await expect(page.getByLabel("Masquer l'e-mail et le téléphone")).toBeChecked();
    const [popup] = await Promise.all([
      page.waitForEvent("popup"),
      page.getByRole("button", { name: "Version imprimable" }).click(),
    ]);
    await popup.waitForLoadState();
    const body = popup.locator("body");
    await expect(body).toContainText(`Confidentiel – usage interne – exporté par ${E2E_ADMIN_FIRST_NAME} ${E2E_ADMIN_LAST_NAME} le `);
    await expect(body).toContainText(organization);
    await expect(body).toContainText("Utilisateurs estimés");
    expect(await popup.content()).not.toContain(email);
    expect(await popup.content()).not.toContain(phone);
    await popup.close();

    // Requêtes directes : en-têtes, masquage et liste filtrée.
    const masked = await page.request.post(PRINT, { headers: { origin: E2E_ORIGIN }, form: { id: contact.id, masquer: "1" } });
    expect(masked.status()).toBe(200);
    expect(masked.headers()["cache-control"]).toContain("no-store");
    expect(masked.headers()["x-robots-tag"]).toContain("noindex");
    expect(masked.headers()["content-type"]).toContain("text/html");
    const maskedHtml = await masked.text();
    expect(maskedHtml).toContain('<meta name="robots" content="noindex, nofollow, noarchive">');
    expect(maskedHtml).not.toContain(email);
    expect(maskedHtml).not.toContain(phone);

    const visible = await page.request.post(PRINT, { headers: { origin: E2E_ORIGIN }, form: { id: contact.id } });
    expect(await visible.text()).toContain(email);

    const list = await page.request.post(PRINT, {
      headers: { origin: E2E_ORIGIN },
      form: { intent: "product", status: "NEW", offer: "cybersecurity", masquer: "1" },
    });
    const listHtml = await list.text();
    expect(listHtml).toContain(organization);
    expect(listHtml).toContain("Filtres : intention : product · statut : Nouvelle · offre : Cybersécurité");
    expect(listHtml).not.toContain(email);

    // Une entrée d'audit par impression : qui, combien, filtres, masquage.
    const entries = await printed();
    expect(entries).toHaveLength(4);
    expect(entries.map((entry) => entry.metadata)).toEqual([
      { format: "print", count: 1, scope: "single", intent: "all", status: "all", offer: "all", contactsMasked: true },
      { format: "print", count: 1, scope: "single", intent: "all", status: "all", offer: "all", contactsMasked: true },
      { format: "print", count: 1, scope: "single", intent: "all", status: "all", offer: "all", contactsMasked: false },
      expect.objectContaining({ scope: "list", intent: "product", status: "NEW", offer: "cybersecurity", contactsMasked: true }),
    ]);
    expect(entries.slice(0, 3).every((entry) => entry.entityId === contact.id)).toBe(true);
    expect((entries[3]!.metadata as { count: number }).count).toBeGreaterThanOrEqual(1);

    // Même session signée 11 minutes plus tard : step-up exigé, rien n'est imprimé ni journalisé.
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
    const stale = await page.request.post(PRINT, {
      headers: { origin: E2E_ORIGIN },
      form: { id: contact.id, masquer: "1" },
      maxRedirects: 0,
    });
    expect(stale.status()).toBe(303);
    expect(stale.headers().location).toBe(`/admin/security/step-up?next=${encodeURIComponent(`/admin/contacts/${contact.id}`)}`);
    expect(await stale.text()).not.toContain(organization);
    await page.goto("/admin/contacts");
    const [stepUp] = await Promise.all([
      page.waitForEvent("popup"),
      page.getByRole("button", { name: "Version imprimable" }).click(),
    ]);
    await expect(stepUp).toHaveURL(/\/admin\/security\/step-up\?next=%2Fadmin%2Fcontacts$/);
    await stepUp.close();
    expect(await printed()).toHaveLength(4);
    await setSession(cookie.value);
  } finally {
    await prisma.contactSubmission.deleteMany({ where: { id: contact.id } });
    await prisma.$disconnect();
  }
});
