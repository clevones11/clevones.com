import { captureSafeEvidence } from "./safe-screenshot";
import { expect, test } from "./test";

const WHATSAPP_FR =
  "https://wa.me/243828320130?text=Bonjour%20CLEVONE%2C%20je%20souhaite%20un%20diagnostic%20gratuit%20de%2030%20minutes%20pour%20mon%20entreprise.";
const WHATSAPP_EN =
  "https://wa.me/243828320130?text=Hello%20CLEVONE%2C%20I%20would%20like%20a%20free%2030-minute%20diagnostic%20for%20my%20business.";

const OFFERS = [
  { value: "custom-web-app", fr: "Application web sur mesure" },
  { value: "website", fr: "Site web" },
  { value: "cybersecurity", fr: "Cybersécurité" },
  { value: "schoolops", fr: "CLEVONE SchoolOps (écoles)" },
  { value: "clevone-dms", fr: "CLEVONE DMS" },
  { value: "other-solution", fr: "Autre" },
];

for (const { path, title, whatsapp, quote, lang } of [
  {
    path: "/domaines/applications-sur-mesure",
    title: "Votre application, faite pour votre entreprise.",
    whatsapp: WHATSAPP_FR,
    quote: "Demander un devis",
    lang: "fr",
  },
  {
    path: "/solutions/custom-web-apps",
    title: "Your application, built for your business.",
    whatsapp: WHATSAPP_EN,
    quote: "Request a quote",
    lang: "en",
  },
]) {
  test(`custom web apps page ${lang}: WhatsApp diagnostic and quote`, async ({ page }) => {
    const response = await page.goto(path);
    expect(response?.status()).toBe(200);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(title);

    const links = page.getByTestId("whatsapp-diagnostic");
    expect(await links.count()).toBeGreaterThanOrEqual(1);
    for (const link of await links.all()) {
      await expect(link).toHaveAttribute("href", whatsapp);
      await expect(link).toHaveAttribute("target", "_blank");
      await expect(link).toHaveAttribute("rel", "noopener noreferrer");
    }

    const jsonLd = await page.locator('script[type="application/ld+json"]').allTextContents();
    const service = jsonLd.map((text) => JSON.parse(text)).find((item) => item["@type"] === "Service");
    expect(service?.provider?.name).toBe("CLEVONE SARL");
    expect(JSON.stringify(service)).not.toMatch(/price|offers/i);

    const alternates = await page.locator('link[rel="alternate"][hreflang]').evaluateAll((nodes) =>
      nodes.map((node) => new URL((node as HTMLLinkElement).href).pathname),
    );
    expect(alternates).toEqual(
      expect.arrayContaining(["/domaines/applications-sur-mesure", "/solutions/custom-web-apps"]),
    );

    await page.getByRole("link", { name: quote }).first().click();
    const form = page.getByTestId("product-inquiry-form");
    await expect(form.locator('select[name="product"]')).toHaveValue("custom-web-app");
  });
}

test("contact form lists the six offers; contact page has the WhatsApp button", async ({ page }) => {
  await page.goto("/collaboration?intent=product");
  const select = page.getByTestId("product-inquiry-form").locator('select[name="product"]');
  await expect(select).toHaveValue("");
  const options = await select.locator("option:not([disabled])").evaluateAll((nodes) =>
    nodes.map((node) => ({ value: (node as HTMLOptionElement).value, fr: node.textContent })),
  );
  expect(options).toEqual(OFFERS);
  await expect(page.getByText("Offre concernée")).toBeVisible();
  await expect(page.getByTestId("whatsapp-diagnostic")).toHaveAttribute("href", WHATSAPP_FR);

  await page.goto("/contact?intent=product&offer=schoolops");
  await expect(page.getByTestId("product-inquiry-form").locator('select[name="product"]')).toHaveValue("schoolops");
  await expect(page.getByTestId("whatsapp-diagnostic")).toHaveAttribute("href", WHATSAPP_EN);

  // An unknown offer is ignored rather than injected.
  await page.goto("/collaboration?intent=product&offer=unknown");
  await expect(page.getByTestId("product-inquiry-form").locator('select[name="product"]')).toHaveValue("");
});

test("home features custom web apps; solutions keep CLEVONE DMS and flag SchoolOps", async ({ page }) => {
  await page.goto("/");
  const offer = page.getByTestId("home-featured-offer");
  await expect(offer.getByTestId("whatsapp-diagnostic")).toHaveAttribute("href", WHATSAPP_FR);
  await expect(page.getByRole("heading", { name: "Applications web sur mesure" })).toBeVisible();
  expect(await page.content()).not.toMatch(/produit phare/i);

  await page.goto("/en");
  await expect(page.getByTestId("home-featured-offer").getByTestId("whatsapp-diagnostic")).toHaveAttribute("href", WHATSAPP_EN);
  expect(await page.content()).not.toMatch(/featured product/i);

  await page.goto("/domaines");
  for (const id of ["custom-web-app", "website", "cybersecurity", "schoolops"]) {
    await expect(page.getByTestId(`offer-${id}`)).toBeVisible();
  }
  await expect(page.getByTestId("offer-schoolops").getByTestId("offer-status")).toHaveText(
    "En préparation — diagnostic et programme pilote pour les écoles privées",
  );
  await expect(page.getByRole("link", { name: "Découvrir CLEVONE DMS" })).toBeVisible();

  await page.goto("/domaines/clevone-dms");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("CLEVONE DMS");
});

test("evidence captures at 375 and 1280 px", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop", "Both widths are captured once, from the desktop project.");
  for (const width of [375, 1280]) {
    await page.setViewportSize({ width, height: width === 375 ? 812 : 800 });
    for (const [path, name] of [
      ["/", "accueil"],
      ["/domaines/applications-sur-mesure", "applications-sur-mesure"],
      ["/collaboration?intent=product&offer=custom-web-app", "contact"],
    ] as const) {
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await captureSafeEvidence(page, `offres-${name}-${width}.png`);
    }
  }
});
