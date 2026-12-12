import assert from "node:assert/strict";
import test from "node:test";

import sitemap from "@/app/sitemap";
import {
  companyPromiseEn,
  companyPromiseFr,
  companyWhatsApp,
  TEAM_EXPERIENCE,
  TEAM_USES_OWN_APPS,
  teamExperienceStatement,
  whatsAppDiagnosticUrl,
  type WhatsAppTopic,
} from "@/lib/constants/company";
import { productOptions, resolveProductOffer } from "@/lib/constants/contact-form-options";
import { contactOfferLabel, contactWhere, parseContactFilters } from "@/lib/contact/admin";
import { getContent } from "@/lib/i18n";
import { expertiseKeys, expertiseSharedContent, expertiseStrengths } from "@/lib/i18n/content/pages";
import { getNavigation } from "@/lib/i18n/navigation";
import { getPathForPage } from "@/lib/i18n/routes";
import { prepareInitiativeSubmissionEmail } from "@/lib/initiative-submission-email";
import { initiativeSubmissionSchema } from "@/lib/validation/initiative-submission";

const offerValues = ["website", "custom-web-app", "cybersecurity", "clevone-dms", "schoolops", "other-solution"];

test("WhatsApp links: single number, encoded FR/EN message adapted to each expertise", () => {
  assert.equal(companyWhatsApp.number, "243828320130");
  const urls = new Set<string>();
  for (const topic of Object.keys(companyWhatsApp.messages) as WhatsAppTopic[]) {
    for (const locale of ["fr", "en"] as const) {
      const url = whatsAppDiagnosticUrl(locale, topic);
      assert.ok(url.startsWith("https://wa.me/243828320130?text="), url);
      assert.doesNotMatch(url, /\s/);
      assert.equal(new URL(url).searchParams.get("text"), companyWhatsApp.messages[topic][locale]);
      urls.add(url);
    }
  }
  assert.equal(urls.size, 8);
  for (const key of expertiseKeys) assert.ok(key in companyWhatsApp.messages, key);
  assert.equal(whatsAppDiagnosticUrl("fr"), whatsAppDiagnosticUrl("fr", "general"));
});

test("team experience stays hidden until the direction provides a figure", () => {
  assert.equal(TEAM_EXPERIENCE.years, null);
  for (const locale of ["fr", "en"] as const) {
    assert.equal(teamExperienceStatement(locale), null);
    assert.equal(teamExperienceStatement(locale, { years: null, basis: "lead" }), null);
    assert.equal(teamExperienceStatement(locale, { years: 7, basis: null }), null);
    // No page carries a hard-coded figure.
    assert.doesNotMatch(JSON.stringify(getContent(locale)), /ans d'expérience|years of (combined )?experience/i);
  }
  assert.equal(
    teamExperienceStatement("fr", { years: 7, basis: "cumulative" }),
    "Une équipe qui cumule plus de 7 ans d'expérience en sites web, applications et cybersécurité.",
  );
  assert.equal(teamExperienceStatement("fr", { years: 7, basis: "lead" }), "Une équipe menée par un expert de 7 ans d'expérience.");
  assert.match(teamExperienceStatement("en", { years: 7, basis: "cumulative" }) ?? "", /7 years/);
  assert.match(teamExperienceStatement("en", { years: 7, basis: "lead" }) ?? "", /7 years/);
});

test("own-applications sentence is off until the Workspace module is live", () => {
  assert.equal(TEAM_USES_OWN_APPS, false);
});

test("six offers, same values in the constant and in the FR/EN form labels", () => {
  assert.deepEqual(productOptions.map((option) => option.value), offerValues);
  for (const locale of ["fr", "en"] as const) {
    const labels = getContent(locale).pages.contact.productForm.productOptions;
    assert.deepEqual(labels.map((option) => option.value), offerValues, locale);
    assert.ok(labels.every((option) => option.label.trim().length > 0), locale);
  }
  assert.equal(resolveProductOffer("custom-web-app"), "custom-web-app");
  assert.equal(resolveProductOffer("<script>"), undefined);
  assert.equal(resolveProductOffer(undefined), undefined);
});

test("schema accepts every offer (legacy values stay valid) and rejects unknown ones", () => {
  const base = {
    intent: "product",
    organizationName: "Fixture SARL",
    contactPerson: "Fixture Contact",
    professionalEmail: "contact@example.test",
    need: "Gestion du stock et des ventes de la boutique.",
    privacyConsent: true,
  };
  for (const product of offerValues) {
    assert.equal(initiativeSubmissionSchema.safeParse({ ...base, product }).success, true, product);
  }
  assert.equal(initiativeSubmissionSchema.safeParse({ ...base, product: "free-laptop" }).success, false);
});

test("notification e-mail names the offer", () => {
  const email = prepareInitiativeSubmissionEmail(
    initiativeSubmissionSchema.parse({
      intent: "product",
      organizationName: "Boutique Fixture",
      contactPerson: "Fixture",
      professionalEmail: "fixture@example.test",
      product: "custom-web-app",
      need: "Stock et caisse encore sur cahier.",
      privacyConsent: true,
    }),
  );
  assert.equal(email.subject, "[Demande produit] Application web sur mesure — Boutique Fixture");
  assert.match(email.sections.map((section) => section.body).join("\n"), /Application web sur mesure/);
});

test("admin offer filter narrows on details.product and ignores unknown values", () => {
  assert.deepEqual(parseContactFilters({ offer: "schoolops" }), { intent: undefined, status: undefined, offer: "schoolops" });
  assert.equal(parseContactFilters({ offer: "'; DROP" }).offer, undefined);
  assert.deepEqual(contactWhere(parseContactFilters({ intent: "product", offer: "custom-web-app" })), {
    intent: "product",
    details: { path: ["product"], equals: "custom-web-app" },
  });
  assert.deepEqual(contactWhere(parseContactFilters({})), {});
  assert.equal(contactOfferLabel("custom-web-app"), "Application web sur mesure");
  assert.equal(contactOfferLabel("legacy-value"), "legacy-value");
  assert.equal(contactOfferLabel(undefined), null);
});

test("three expertise pages: FR/EN routes, sitemap, parity and quote offer", () => {
  const routes = {
    websites: ["/domaines/sites-web", "/solutions/websites", "website"],
    customWebApps: ["/domaines/applications-sur-mesure", "/solutions/custom-web-apps", "custom-web-app"],
    cybersecurity: ["/domaines/cybersecurite", "/solutions/cybersecurity", "cybersecurity"],
  } as const;
  const urls = sitemap().map((entry) => new URL(entry.url).pathname);
  for (const key of expertiseKeys) {
    const [frPath, enPath, offer] = routes[key];
    assert.equal(getPathForPage(key, "fr"), frPath);
    assert.equal(getPathForPage(key, "en"), enPath);
    assert.ok(urls.includes(frPath) && urls.includes(enPath), key);
    const fr = getContent("fr").pages[key];
    const en = getContent("en").pages[key];
    assert.equal(fr.offer, offer);
    assert.equal(en.offer, offer);
    for (const section of ["audience", "services", "examples"] as const) {
      assert.equal(fr[section].items.length, en[section].items.length, `${key}.${section}`);
    }
    assert.equal(Boolean(fr.whyNow), key === "cybersecurity");
    assert.deepEqual(fr.whyNow?.sources.map((s) => s.href), en.whyNow?.sources.map((s) => s.href));
  }
  assert.equal(expertiseSharedContent.fr.process.steps.length, 4);
  assert.equal(expertiseSharedContent.en.process.steps.length, 4);
  assert.equal(expertiseStrengths.fr.length, expertiseStrengths.en.length);
  assert.equal(expertiseSharedContent.fr.applied.items.length, expertiseSharedContent.en.applied.items.length);
  assert.equal(getContent("fr").pages.home.hero.title, companyPromiseFr);
  assert.equal(getContent("en").pages.home.hero.title, companyPromiseEn);
});

test("menu keeps five entries; Expertises leads to the three pages", () => {
  for (const locale of ["fr", "en"] as const) {
    const { main } = getNavigation(locale);
    assert.equal(main.length, 5, locale);
    const group = main.find((item) => item.children);
    assert.deepEqual(group?.children?.map((item) => item.href), expertiseKeys.map((key) => getPathForPage(key, locale)));
  }
});

test("public copy publishes nothing excluded by the direction", () => {
  for (const locale of ["fr", "en"] as const) {
    const { pages } = getContent(locale);
    const { schoolOps } = pages.solutions;
    assert.match(schoolOps.status, locale === "fr" ? /^En préparation/ : /^In preparation/);
    assert.match(schoolOps.description, locale === "fr" ? /pas encore disponible/ : /not available yet/);

    const hero = { ...pages.home.hero, proofs: undefined };
    const published = JSON.stringify([
      pages.websites, pages.customWebApps, pages.cybersecurity, schoolOps,
      pages.home.expertises, hero, expertiseSharedContent[locale], expertiseStrengths[locale],
    ]);
    // No price, certification, client reference or sister brand.
    assert.doesNotMatch(published, /\d\s?(\$|USD|FC|CDF)|\$\s?\d|certifi|référence client|client reference|bit2learn|btlearn/i, locale);
    assert.doesNotMatch(published, /produit phare|featured product/i, locale);

    // Regulatory context: drafts only, no approval or obligation claimed.
    const whyNow = JSON.stringify(pages.cybersecurity.whyNow);
    assert.match(whyNow, locale === "fr" ? /projets d'arrêtés/ : /draft ministerial orders/);
    assert.doesNotMatch(published, /agréé|conforme ANCY|en vigueur|adopté|vous devez|approved by|ANCY-compliant|in force|you must comply|required by law/i, locale);
    assert.match(JSON.stringify(pages.cybersecurity.services), locale === "fr" ? /autorisation écrite uniquement/ : /Only with your written authorization/);
  }
});
