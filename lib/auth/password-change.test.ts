// T105 : règles du changement de mot de passe. Données fictives uniquement.
import assert from "node:assert/strict";
import { test } from "node:test";

import { passwordChangeIssues, readPasswordChangeInput } from "@/lib/auth/password-change";

const person = { email: "personne.fictive@example.test", firstName: "Personne", lastName: "Fictive" };
const STRONG = "Bonne-Phrase-Secrete-2026";

test("passwordChangeIssues : accepte un mot de passe fort, confirmé et nouveau", () => {
  assert.deepEqual(
    passwordChangeIssues({ currentPassword: "Ancien-Mot-de-passe-1", newPassword: STRONG, confirmPassword: STRONG }, person),
    [],
  );
});

test("passwordChangeIssues : confirmation différente, identique à l'actuel, politique", () => {
  assert.deepEqual(
    passwordChangeIssues({ currentPassword: "x", newPassword: STRONG, confirmPassword: `${STRONG}!` }, person),
    ["Les deux saisies du nouveau mot de passe sont différentes."],
  );
  assert.deepEqual(
    passwordChangeIssues({ currentPassword: STRONG, newPassword: STRONG, confirmPassword: STRONG }, person),
    ["Le nouveau mot de passe doit être différent de l'actuel."],
  );
  const faible = passwordChangeIssues({ currentPassword: "x", newPassword: "court", confirmPassword: "court" }, person);
  assert.ok(faible.some((message) => /au moins 12 caractères/.test(message)), faible.join("\n"));
  const nom = passwordChangeIssues(
    { currentPassword: "x", newPassword: "Fictive-2026-Phrase!", confirmPassword: "Fictive-2026-Phrase!" },
    person,
  );
  assert.ok(nom.some((message) => /prénom ou le nom/.test(message)), nom.join("\n"));
});

test("readPasswordChangeInput : champs absents vides, saisies tronquées à 256 caractères", () => {
  const form = new FormData();
  form.set("currentPassword", "a".repeat(400));
  assert.deepEqual(readPasswordChangeInput(form), { currentPassword: "a".repeat(256), newPassword: "", confirmPassword: "" });
});
