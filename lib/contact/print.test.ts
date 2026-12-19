// T103 : libellés de la fiche et version imprimable. Données fictives uniquement.
import assert from "node:assert/strict";
import test from "node:test";

import { contactDetailEntries } from "@/lib/contact/admin";
import {
  confidentialNotice,
  describeFilters,
  formatPrintDate,
  printActorName,
  renderContactsPrintHtml,
  type PrintableContact,
} from "@/lib/contact/print";

const FAKE_EMAIL = "fiche.fictive@example.test";
const FAKE_PHONE = "+000 00 000 0000";

const row: PrintableContact = {
  id: "fictif1",
  createdAt: new Date("2026-12-01T08:30:00Z"),
  status: "IN_PROGRESS",
  intent: "product",
  locale: "fr",
  organizationName: "Organisation fictive <script>alert(1)</script>",
  contactPerson: "Personne Fictive",
  professionalEmail: FAKE_EMAIL,
  phone: FAKE_PHONE,
  details: {
    product: "cybersecurity",
    need: "Besoin fictif de test.",
    location: "Ville fictive",
    estimatedUsers: "25",
    privacyConsent: true,
  },
};

const exportedAt = new Date("2026-12-19T13:45:00Z");

test("contactDetailEntries : libellés français, offre lisible, Oui/Non, clé inconnue conservée", () => {
  assert.deepEqual(contactDetailEntries(row.details), [
    ["Offre concernée", "Cybersécurité"],
    ["Besoin", "Besoin fictif de test."],
    ["Localisation", "Ville fictive"],
    ["Utilisateurs estimés", "25"],
    ["Consentement confidentialité", "Oui"],
  ]);
  assert.deepEqual(contactDetailEntries({ complianceConfirmation: false, website: "", ancienneCle: "x" }), [
    ["Confirmation de gouvernance", "Non"],
    ["ancienneCle", "x"],
  ]);
  assert.deepEqual(contactDetailEntries(null), []);
  assert.deepEqual(contactDetailEntries(["x"]), []);
});

test("mention confidentielle, date et nom de l'admin", () => {
  assert.equal(formatPrintDate(exportedAt), "19/12/2026 à 13:45 UTC");
  assert.equal(printActorName({ firstName: "Admin", lastName: "Fictif", email: "a@example.test" }), "Admin Fictif");
  assert.equal(printActorName({ firstName: " ", lastName: "", email: "a@example.test" }), "a@example.test");
  assert.equal(
    confidentialNotice("Admin Fictif", exportedAt),
    "Confidentiel – usage interne – exporté par Admin Fictif le 19/12/2026 à 13:45 UTC",
  );
  assert.equal(describeFilters({}), "aucun filtre");
  assert.equal(
    describeFilters({ intent: "product", status: "NEW", offer: "cybersecurity" }),
    "intention : product · statut : Nouvelle · offre : Cybersécurité",
  );
});

test("version imprimable : en-tête, mention, libellés, aucune clé technique, HTML échappé", () => {
  const html = renderContactsPrintHtml({ rows: [row], exportedBy: "Admin Fictif", exportedAt, maskContacts: false, filters: {} });
  assert.match(html, /<p class="raison">CLEVONE SARL<\/p>/);
  assert.match(html, /#173766/);
  assert.match(html, /#d49d36/);
  assert.match(html, /@media print/);
  assert.match(html, /<meta name="robots" content="noindex, nofollow, noarchive">/);
  assert.equal(html.split("Confidentiel – usage interne – exporté par Admin Fictif le 19/12/2026 à 13:45 UTC").length - 1, 2, "en tête et en pied de page");
  for (const label of ["Besoin", "Localisation", "Utilisateurs estimés", "Consentement confidentialité", "Offre concernée"]) {
    assert.ok(html.includes(`<dt>${label}</dt>`), label);
  }
  for (const key of ["need", "location", "estimatedUsers", "privacyConsent"]) {
    assert.ok(!html.includes(`<dt>${key}</dt>`), key);
  }
  assert.ok(html.includes(FAKE_EMAIL) && html.includes(FAKE_PHONE), "coordonnées visibles quand non masquées");
  assert.ok(!html.includes("<script>"), "aucun script injecté");
  assert.match(html, /Organisation fictive &lt;script&gt;/);
  assert.match(html, /1 demande\(s\) · Filtres : aucun filtre · e-mail et téléphone visibles/);
});

test("version imprimable : e-mail et téléphone absents une fois masqués", () => {
  // Même si la ligne les contenait encore, le rendu masqué ne les écrit pas.
  const html = renderContactsPrintHtml({ rows: [row], exportedBy: "Admin Fictif", exportedAt, maskContacts: true, filters: null });
  assert.ok(!html.includes(FAKE_EMAIL), "e-mail absent");
  assert.ok(!html.includes(FAKE_PHONE), "téléphone absent");
  assert.ok(!html.includes("<dt>E-mail</dt>") && !html.includes("<dt>Téléphone</dt>"));
  assert.match(html, /Fiche d&#39;une demande · e-mail et téléphone masqués/);
  assert.ok(html.includes("Personne Fictive"), "le nom du contact reste");
});
