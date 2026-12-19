// T106 : le SUPER_ADMIN réinitialise la MFA et le mot de passe d'un compte d'équipe.
// Données fictives uniquement.
import { PrismaClient } from "@prisma/client";

import { completeEnrollment, loginE2eAdmin, requireE2eDatabase } from "./admin-login";
import { E2E_ORIGIN } from "./env";
import { createE2eAccount } from "./seed";
import { expect, test, type Page } from "./test";

const TEMPORARY = "Provisoire-2026!kL";
const CHOSEN = "Retour-Equipe-2026!mN";

async function signIn(page: Page, email: string, password: string) {
  await page.goto("/workspace/login");
  await page.locator("#email").fill(email);
  await page.locator("#password").fill(password);
  await page.getByRole("button", { name: "Se connecter" }).click();
}

test("SUPER_ADMIN : MFA et mot de passe réinitialisés, sessions fermées, journal", async ({ page, browser }) => {
  if (!process.env.CI) {
    try {
      requireE2eDatabase();
    } catch {
      test.skip(true, "Loopback e2e PostgreSQL is required.");
    }
  }
  const databaseUrl = requireE2eDatabase();
  const prisma = new PrismaClient({ datasources: { db: { url: databaseUrl } } });
  const member = await createE2eAccount(databaseUrl, "STAFF_MEMBER");
  const context = await browser.newContext({ baseURL: E2E_ORIGIN });
  try {
    // Le membre a une session ouverte, MFA configurée.
    const person = await context.newPage();
    await signIn(person, member.email, member.password);
    await person.getByRole("button", { name: "Configurer la MFA" }).click();
    await completeEnrollment(person);
    await person.getByRole("link", { name: /enregistré mes codes/ }).click();
    await expect(person.getByRole("heading", { name: /^Bonjour/ })).toBeVisible();

    // Un ADMIN technique ne voit pas le formulaire et l'API le refuse.
    const techContext = await browser.newContext({ baseURL: E2E_ORIGIN });
    const tech = await techContext.newPage();
    await loginE2eAdmin(tech, "ADMIN");
    await tech.goto("/admin/users");
    await expect(tech.getByText("Réinitialiser l'accès")).toHaveCount(0);
    const byAdmin = await tech.request.post(`/api/admin/users/${member.id}/reset-access`, {
      headers: { origin: E2E_ORIGIN },
      data: { resetMfa: true, temporaryPassword: null },
    });
    expect(byAdmin.status()).toBe(403);
    await techContext.close();

    // Le SUPER_ADMIN, MFA vérifiée à l'instant (step-up frais), réinitialise les deux.
    await loginE2eAdmin(page, "SUPER_ADMIN");
    await page.goto("/admin/users");
    const details = page.locator("details", { has: page.locator(`input[name="userId"][value="${member.id}"]`) });
    await details.locator("summary").click();
    const form = page.getByRole("form", { name: `Réinitialiser l'accès de ${member.email}` });
    await form.getByLabel(/^MFA/).check();
    await form.getByLabel(/^Mot de passe : en donner/).check();
    await form.getByLabel("Mot de passe provisoire").fill(TEMPORARY);
    await form.getByRole("button", { name: "Réinitialiser" }).click();
    await expect(form.getByText(`${member.email} : MFA et mot de passe réinitialisé(s), sessions fermées.`)).toBeVisible();

    // La session ouverte du membre est fermée.
    await person.goto("/workspace/reports");
    await expect(person).toHaveURL(/\/workspace\/login(\?|$)/);

    // L'ancien mot de passe ne passe plus ; le provisoire impose MFA puis nouveau mot de passe.
    await signIn(person, member.email, member.password);
    await expect(person).toHaveURL(/\/workspace\/login(\?|$)/);
    await expect(person.getByRole("button", { name: "Configurer la MFA" })).toHaveCount(0);
    await signIn(person, member.email, TEMPORARY);
    await person.getByRole("button", { name: "Configurer la MFA" }).click();
    await completeEnrollment(person);
    await person.getByRole("link", { name: /enregistré mes codes/ }).click();
    await expect(person).toHaveURL(/\/workspace\/password$/);
    await person.locator("#currentPassword").fill(TEMPORARY);
    await person.locator("#newPassword").fill(CHOSEN);
    await person.locator("#confirmPassword").fill(CHOSEN);
    await person.getByRole("button", { name: "Enregistrer mon mot de passe" }).click();
    await expect(person.getByRole("heading", { name: /^Bonjour/ })).toBeVisible();

    const entries = await prisma.auditLog.findMany({
      where: { entityId: member.id, action: "STAFF_ACCESS_RESET" },
      select: { metadata: true },
    });
    expect(entries).toEqual([{ metadata: { email: member.email, mfa: true, password: true } }]);
  } finally {
    await context.close();
    await prisma.auditLog.deleteMany({ where: { entityId: member.id } });
    await prisma.user.delete({ where: { id: member.id } });
    await prisma.$disconnect();
  }
});
