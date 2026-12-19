// T107 : la console X200 Control Center n'existe plus, même pour un SUPER_ADMIN.
import { loginE2eAdmin, requireE2eDatabase } from "./admin-login";
import { E2E_ORIGIN } from "./env";
import { expect, test } from "./test";

test("console X200 retirée : pages et API en 404, plus de lien dans l'admin", async ({ page }) => {
  if (!process.env.CI) {
    try {
      requireE2eDatabase();
    } catch {
      test.skip(true, "Loopback e2e PostgreSQL is required.");
    }
  }
  // Connexion avec MFA vérifiée à l'instant : step-up frais.
  await loginE2eAdmin(page, "SUPER_ADMIN");

  await page.goto("/admin/dashboard");
  await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();
  await expect(page.locator('a[href*="/admin/x200"]')).toHaveCount(0);
  await expect(page.getByText("Control Center")).toHaveCount(0);

  expect((await page.goto("/admin/x200"))!.status()).toBe(404);
  for (const path of ["status", "activity", "tasks"]) {
    expect((await page.request.get(`/api/admin/x200/${path}`)).status(), path).toBe(404);
  }
  for (const path of ["actions", "human-actions"]) {
    const response = await page.request.post(`/api/admin/x200/${path}`, {
      headers: { origin: E2E_ORIGIN },
      data: { action: "AUTOPILOT_START" },
    });
    expect(response.status(), path).toBe(404);
  }
});
