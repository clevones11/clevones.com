import { captureSafeEvidence } from "./safe-screenshot";
import { expect, test } from "./test";

const wa = (message: string) => `https://wa.me/243828320130?text=${encodeURIComponent(message)}`;
const WHATSAPP_FR = wa("Bonjour CLEVONE, je souhaite un diagnostic gratuit de 30 minutes pour mon entreprise.");
const WHATSAPP_EN = wa("Hello CLEVONE, I would like a free 30-minute diagnostic for my business.");
const EXPERIENCE = /ans d.expérience|years of (combined )?experience/i;

const OFFERS = [
  { value: "website", fr: "Site web" },
  { value: "custom-web-app", fr: "Application web sur mesure" },
  { value: "cybersecurity", fr: "Cybersécurité" },
  { value: "clevone-dms", fr: "CLEVONE DMS" },
  { value: "schoolops", fr: "CLEVONE SchoolOps (écoles)" },
  { value: "other-solution", fr: "Autre" },
];

const PAGES = [
  {
    offer: "website",
    fr: {
      path: "/domaines/sites-web",
      title: "Un site professionnel sécurisé, hébergé et maintenu.",
      whatsapp: wa("Bonjour CLEVONE, je souhaite un diagnostic gratuit de 30 minutes pour un site web."),
    },
    en: {
      path: "/solutions/websites",
      title: "A professional website: secure, hosted and maintained.",
      whatsapp: wa("Hello CLEVONE, I would like a free 30-minute diagnostic for a website."),
    },
  },
  {
    offer: "custom-web-app",
    fr: {
      path: "/domaines/applications-sur-mesure",
      title: "Votre application, faite pour votre entreprise.",
      whatsapp: wa("Bonjour CLEVONE, je souhaite un diagnostic gratuit de 30 minutes pour une application web sur mesure."),
    },
    en: {
      path: "/solutions/custom-web-apps",
      title: "Your application, built for your business.",
      whatsapp: wa("Hello CLEVONE, I would like a free 30-minute diagnostic for a custom web application."),
    },
  },
  {
    offer: "cybersecurity",
    fr: {
      path: "/domaines/cybersecurite",
      title: "Une équipe formée est votre première protection contre les cyberattaques.",
      whatsapp: wa("Bonjour CLEVONE, je souhaite un diagnostic gratuit de 30 minutes sur la cybersécurité de mon organisation."),
    },
    en: {
      path: "/solutions/cybersecurity",
      title: "A trained team is your first protection against cyberattacks.",
      whatsapp: wa("Hello CLEVONE, I would like a free 30-minute diagnostic on my organization's cybersecurity."),
    },
  },
];

for (const { offer, ...locales } of PAGES) {
  for (const lang of ["fr", "en"] as const) {
    const { path, title, whatsapp } = locales[lang];
    test(`${offer} page ${lang}: content, WhatsApp link and preselected quote`, async ({ page }) => {
      const response = await page.goto(path);
      expect(response?.status()).toBe(200);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(title);
      await expect(page.locator("html")).toHaveAttribute("lang", lang);

      const links = page.getByTestId("whatsapp-diagnostic");
      await expect(links).toHaveCount(2);
      for (const link of await links.all()) {
        await expect(link).toHaveAttribute("href", whatsapp);
        await expect(link).toHaveAttribute("target", "_blank");
        await expect(link).toHaveAttribute("rel", "noopener noreferrer");
      }
      await expect(page.getByTestId("applied-security")).toBeVisible();
      expect(await page.content()).not.toMatch(EXPERIENCE);

      const jsonLd = await page.locator('script[type="application/ld+json"]').allTextContents();
      const service = jsonLd.map((text) => JSON.parse(text)).find((item) => item["@type"] === "Service");
      expect(service?.provider?.name).toBe("CLEVONE SARL");
      expect(JSON.stringify(service)).not.toMatch(/price|offers/i);

      const alternates = await page.locator('link[rel="alternate"][hreflang]').evaluateAll((nodes) =>
        nodes.map((node) => new URL((node as HTMLLinkElement).href).pathname),
      );
      expect(alternates).toEqual(expect.arrayContaining([locales.fr.path, locales.en.path]));

      await page.getByRole("main").getByRole("link", { name: lang === "fr" ? "Demander un devis" : "Request a quote" }).first().click();
      await expect(page.getByTestId("product-inquiry-form").locator('select[name="product"]')).toHaveValue(offer);
    });
  }
}

test("cybersecurity page links its sources and claims no approval", async ({ page }) => {
  for (const path of ["/domaines/cybersecurite", "/solutions/cybersecurity"]) {
    await page.goto(path);
    const sources = page.getByTestId("sources").getByRole("link");
    await expect(sources).toHaveCount(3);
    const hrefs = await sources.evaluateAll((nodes) => nodes.map((node) => (node as HTMLAnchorElement).href));
    expect(hrefs).toEqual(
      expect.arrayContaining([
        "https://www.interpol.int/News-and-Events/News/2026/INTERPOL-report-finds-AI-linked-to-more-than-half-of-cybercrime-in-africa",
        "https://acp.cd/economie/cybersecurite-un-atelier-de-validation-de-sept-arretes-lance-a-kinshasa/",
      ]),
    );
    expect(await page.getByRole("main").innerText()).not.toMatch(/agréé|certifi|en vigueur|in force|approved by/i);
  }
});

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

test("home: promise, three equal expertises, no DMS block, no experience claim", async ({ page }) => {
  for (const { path, title, whatsapp } of [
    { path: "/", title: /sécurisés dès la conception.*cyberattaques/, whatsapp: WHATSAPP_FR },
    { path: "/en", title: /secure by design.*cyberattacks/, whatsapp: WHATSAPP_EN },
  ]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(title);
    const hero = page.locator("#page-hero");
    await expect(hero.getByTestId("whatsapp-diagnostic")).toHaveAttribute("href", whatsapp);
    const lang = path === "/" ? "fr" : "en";
    for (const [index, key] of ["websites", "customWebApps", "cybersecurity"].entries()) {
      const card = page.getByTestId(`expertise-${key}`);
      await expect(card.getByTestId("whatsapp-diagnostic")).toHaveAttribute("href", PAGES[index][lang].whatsapp);
      await expect(card.locator(`a[href="${PAGES[index][lang].path}"]`)).toBeVisible();
    }
    await expect(page.getByTestId("applied-security")).toBeVisible();
    await expect(page.getByTestId("team-experience")).toHaveCount(0);
    expect(await page.content()).not.toMatch(/produit phare|featured product/i);
    expect(await page.content()).not.toMatch(EXPERIENCE);
    await expect(page.getByRole("main").getByText("CLEVONE DMS")).toHaveCount(0);
  }
});

test("solutions: expertises first, then CLEVONE DMS and SchoolOps in preparation", async ({ page }) => {
  await page.goto("/domaines");
  for (const key of ["websites", "customWebApps", "cybersecurity"]) {
    await expect(page.getByTestId(`expertise-${key}`)).toBeVisible();
  }
  await expect(page.getByTestId("offer-status")).toHaveText(
    "En préparation — diagnostic et programme pilote pour les écoles privées",
  );
  const headings = await page.getByRole("main").getByRole("heading", { level: 2 }).allTextContents();
  expect(headings.slice(0, 3)).toEqual([
    "Trois expertises, une promesse : la sécurité",
    "CLEVONE DMS",
    "CLEVONE SchoolOps",
  ]);
  await page.getByRole("link", { name: "Découvrir CLEVONE DMS" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("CLEVONE DMS");
});

test("menu: Expertises leads to the three pages and stays on one line at 1280 px", async ({ page }, testInfo) => {
  await page.goto("/");
  if (testInfo.project.name === "mobile") {
    await page.getByRole("button", { name: "Ouvrir le menu" }).click();
    const group = page.getByRole("group", { name: "Expertises" });
    await expect(group.getByRole("link")).toHaveCount(3);
    await group.getByRole("link", { name: "Cybersécurité" }).click();
  } else {
    const nav = page.getByRole("navigation", { name: "Navigation principale" });
    const tops = await nav.locator(":scope > a, :scope > div > button").evaluateAll((nodes) =>
      nodes.map((node) => {
        const { top, height } = node.getBoundingClientRect();
        return { middle: Math.round(top + height / 2), height };
      }),
    );
    expect(tops).toHaveLength(6); // Five entries + "Plus".
    expect(Math.max(...tops.map((t) => t.middle)) - Math.min(...tops.map((t) => t.middle))).toBeLessThanOrEqual(2);
    expect(Math.max(...tops.map((t) => t.height))).toBeLessThan(30);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await nav.getByRole("button", { name: "Expertises" }).click();
    await expect(page.getByRole("menuitem")).toHaveCount(3);
    await page.getByRole("menuitem", { name: "Cybersécurité" }).click();
  }
  await expect(page).toHaveURL(/\/domaines\/cybersecurite$/);
});

test("evidence captures at 375 and 1280 px", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop", "Both widths are captured once, from the desktop project.");
  for (const width of [375, 1280]) {
    await page.setViewportSize({ width, height: width === 375 ? 812 : 800 });
    for (const [path, name] of [
      ["/", "accueil"],
      ["/domaines/sites-web", "sites-web"],
      ["/domaines/applications-sur-mesure", "applications-sur-mesure"],
      ["/domaines/cybersecurite", "cybersecurite"],
    ] as const) {
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), `${path} ${width}`).toBe(true);
      await captureSafeEvidence(page, `expertises-${name}-${width}.png`);
    }
  }
});
