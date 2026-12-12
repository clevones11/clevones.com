import assert from "node:assert/strict";
import test from "node:test";

import sitemap from "@/app/sitemap";
import {
  companyWhatsApp,
  whatsAppDiagnosticUrl,
  whatsAppDiagnosticUrlEn,
  whatsAppDiagnosticUrlFr,
} from "@/lib/constants/company";
import { productOptions, resolveProductOffer } from "@/lib/constants/contact-form-options";
import { contactOfferLabel, contactWhere, parseContactFilters } from "@/lib/contact/admin";
import { getContent } from "@/lib/i18n";
import { getPathForPage } from "@/lib/i18n/routes";
import { prepareInitiativeSubmissionEmail } from "@/lib/initiative-submission-email";
import { initiativeSubmissionSchema } from "@/lib/validation/initiative-submission";

const offerValues = ["custom-web-app", "website", "cybersecurity", "schoolops", "clevone-dms", "other-solution"];

test("WhatsApp diagnostic link: single number, pre-filled message encoded in the URL", () => {
  assert.equal(companyWhatsApp.number, "243828320130");
  assert.equal(
    companyWhatsApp.diagnosticMessageFr,
    "Bonjour CLEVONE, je souhaite un diagnostic gratuit de 30 minutes pour mon entreprise.",
  );
  for (const [url, message] of [
    [whatsAppDiagnosticUrlFr, companyWhatsApp.diagnosticMessageFr],
    [whatsAppDiagnosticUrlEn, companyWhatsApp.diagnosticMessageEn],
  ] as const) {
    assert.ok(url.startsWith("https://wa.me/243828320130?text="), url);
    assert.doesNotMatch(url, /\s/);
    assert.equal(new URL(url).searchParams.get("text"), message);
  }
  assert.equal(
    whatsAppDiagnosticUrlFr,
    "https://wa.me/243828320130?text=Bonjour%20CLEVONE%2C%20je%20souhaite%20un%20diagnostic%20gratuit%20de%2030%20minutes%20pour%20mon%20entreprise.",
  );
  assert.equal(whatsAppDiagnosticUrl("fr"), whatsAppDiagnosticUrlFr);
  assert.equal(whatsAppDiagnosticUrl("en"), whatsAppDiagnosticUrlEn);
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

test("custom web apps page: FR/EN routes, sitemap and parity", () => {
  assert.equal(getPathForPage("customWebApps", "fr"), "/domaines/applications-sur-mesure");
  assert.equal(getPathForPage("customWebApps", "en"), "/solutions/custom-web-apps");
  const urls = sitemap().map((entry) => new URL(entry.url).pathname);
  assert.ok(urls.includes("/domaines/applications-sur-mesure"));
  assert.ok(urls.includes("/solutions/custom-web-apps"));

  const fr = getContent("fr").pages.customWebApps;
  const en = getContent("en").pages.customWebApps;
  assert.equal(fr.hero.title, "Votre application, faite pour votre entreprise.");
  assert.equal(fr.examples.items.length, 5);
  assert.equal(fr.process.steps.length, 4);
  for (const key of ["examples", "strengths"] as const) {
    assert.equal(fr[key].items.length, en[key].items.length, key);
  }
  assert.equal(fr.process.steps.length, en.process.steps.length);
  assert.equal(fr.hero.quoteHref, "/collaboration?intent=product&offer=custom-web-app");
  assert.equal(en.hero.quoteHref, "/contact?intent=product&offer=custom-web-app");
  assert.equal(fr.strengths.security, "Sécurité intégrée dès la conception de chaque application.");
});

test("SchoolOps is never presented as available; offer copy publishes nothing excluded", () => {
  for (const locale of ["fr", "en"] as const) {
    const { pages } = getContent(locale);
    const offers = pages.solutions.offers.items;
    assert.deepEqual(offers.map((offer) => offer.id), ["custom-web-app", "website", "cybersecurity", "schoolops"]);
    const schoolOps = offers.find((offer) => offer.id === "schoolops");
    assert.ok(schoolOps && "status" in schoolOps && schoolOps.status, locale);
    assert.match(schoolOps.status, locale === "fr" ? /^En préparation/ : /^In preparation/);
    assert.match(schoolOps.description, locale === "fr" ? /pas encore disponible/ : /not available yet/);

    const published = JSON.stringify([pages.customWebApps, pages.solutions.offers, pages.home.featuredOffer, pages.home.hero]);
    // No price, certification, regulatory claim or client reference.
    assert.doesNotMatch(published, /\d\s?(\$|USD|FC|CDF)|\$\s?\d|certifi|ANCY|ordonnance|ordinance|référence client|client reference/i, locale);
    assert.doesNotMatch(published, /produit phare|featured product/i, locale);
  }
});
