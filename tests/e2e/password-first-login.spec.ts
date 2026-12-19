// T105 : un compte créé par un administrateur choisit son mot de passe avant tout accès.
// Données fictives uniquement.
import { PrismaClient } from "@prisma/client";

import { completeEnrollment, loginE2eAdmin, requireE2eDatabase } from "./admin-login";
import { E2E_ORIGIN } from "./env";
import { expect, test } from "./test";

const INITIAL = "Initial-Console-2026!aB";
const CHOSEN = "Choisi-Par-Moi-2026!cD";

test("compte ADMIN créé par la console : changement obligatoire, journalisé", async ({ page, browser }, testInfo) => {
  if (!process.env.CI) {
    try {
      requireE2eDatabase();
    } catch {
      test.skip(true, "Loopback e2e PostgreSQL is required.");
    }
  }
  const prisma = new PrismaClient({ datasources: { db: { url: requireE2eDatabase() } } });
  const email = `t105.admin.${testInfo.project.name}.${Date.now()}@example.test`;
  try {
    // Un SUPER_ADMIN créé directement en base (comme 35-first-admin.sh) n'a rien à changer.
    await loginE2eAdmin(page, "SUPER_ADMIN");
    await page.goto("/admin/users");
    const form = page.locator("form").filter({ has: page.getByRole("button", { name: "Créer", exact: true }) });
    await form.locator('input[name="email"]').fill(email);
    await form.locator('input[name="firstName"]').fill("Testeur");
    await form.locator('input[name="lastName"]').fill("Fictif");
    await form.locator('input[name="password"]').fill(INITIAL);
    await form.locator('select[name="role"]').selectOption("ADMIN");
    await form.getByRole("button", { name: "Créer", exact: true }).click();
    await expect(page.getByText(`Compte ${email} créé.`)).toBeVisible();
    const created = await prisma.user.findUniqueOrThrow({ where: { email } });
    expect(created.passwordChangeRequired).toBe(true);

    // Première connexion : mot de passe, MFA obligatoire, puis changement du mot de passe.
    const context = await browser.newContext({ baseURL: E2E_ORIGIN });
    const holder = await context.newPage();
    await holder.goto("/admin/login");
    await holder.locator('input[name="email"]').fill(email);
    await holder.locator('input[name="password"]').fill(INITIAL);
    await holder.getByRole("button", { name: "Sign in" }).click();
    await expect(holder).toHaveURL(/\/admin\/login\/mfa\/setup/);
    await holder.getByRole("button", { name: "Configurer la MFA" }).click();
    await completeEnrollment(holder);
    await holder.getByRole("link", { name: /enregistré mes codes/ }).click();
    await expect(holder).toHaveURL(/\/admin\/security\/password$/);

    // Rien d'autre n'est accessible : pages redirigées, API refusées.
    for (const path of ["/admin/dashboard", "/admin/users", "/admin/contacts", "/portal"]) {
      await holder.goto(path);
      await expect(holder, path).toHaveURL(/\/admin\/security\/password$/);
    }
    expect((await holder.request.get("/api/admin/users")).status()).toBe(401);

    const submit = async (current: string, next: string, confirm: string) => {
      await holder.locator("#currentPassword").fill(current);
      await holder.locator("#newPassword").fill(next);
      await holder.locator("#confirmPassword").fill(confirm);
      await holder.getByRole("button", { name: "Enregistrer mon mot de passe" }).click();
    };
    await submit("Mauvais-Mot-2026!xx", CHOSEN, CHOSEN);
    await expect(holder.locator("form [role=alert]")).toContainText("Mot de passe actuel incorrect.");
    // Assez long pour le navigateur (minLength), refusé par la politique du serveur.
    await submit(INITIAL, "Faible123456", "Faible123456");
    await expect(holder.locator("form [role=alert]")).toContainText("au moins un caractère spécial");
    await submit(INITIAL, CHOSEN, `${CHOSEN}x`);
    await expect(holder.locator("form [role=alert]")).toContainText("Les deux saisies du nouveau mot de passe sont différentes.");
    await submit(INITIAL, INITIAL, INITIAL);
    await expect(holder.locator("form [role=alert]")).toContainText("différent de l'actuel");
    await submit(INITIAL, CHOSEN, CHOSEN);
    await expect(holder).toHaveURL(/\/admin\/dashboard$/);
    await expect(holder.getByRole("heading", { name: "Dashboard" })).toBeVisible();
    expect((await holder.request.get("/api/admin/users")).status()).toBe(200);

    const after = await prisma.user.findUniqueOrThrow({ where: { email } });
    expect(after.passwordChangeRequired).toBe(false);
    expect(after.sessionVersion).toBe(created.sessionVersion + 1);
    const actions = await prisma.auditLog.findMany({
      where: { entityId: created.id, action: { in: ["PASSWORD_CHANGED", "PASSWORD_CHANGE_FAILED"] } },
      orderBy: { createdAt: "asc" },
      select: { action: true, actorId: true, metadata: true },
    });
    expect(actions).toEqual([
      { action: "PASSWORD_CHANGE_FAILED", actorId: created.id, metadata: { surface: "admin", reason: "current_password" } },
      { action: "PASSWORD_CHANGED", actorId: created.id, metadata: { surface: "admin", required: true } },
    ]);

    // L'ancien mot de passe ne fonctionne plus.
    await context.clearCookies();
    await holder.goto("/admin/login");
    await holder.locator('input[name="email"]').fill(email);
    await holder.locator('input[name="password"]').fill(INITIAL);
    await holder.getByRole("button", { name: "Sign in" }).click();
    await expect(holder).toHaveURL(/\/admin\/login(\?|$)/);
    await context.close();
  } finally {
    const user = await prisma.user.findUnique({ where: { email }, select: { id: true } });
    if (user) {
      await prisma.user.delete({ where: { id: user.id } });
    }
    await prisma.$disconnect();
  }
});
