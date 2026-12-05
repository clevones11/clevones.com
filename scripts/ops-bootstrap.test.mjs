// Tests des scripts d'installation du serveur (T094) : syntaxe, contrat
// (--help, --dry-run, set -euo pipefail), fonctions .env et secrets de
// ops/bootstrap/lib/commun.sh, configuration Nginx et systemd, guide.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { findShellScripts, runShellcheck } from "./ci-shellcheck.mjs";

const ROOT = new URL("..", import.meta.url).pathname;
const COMMUN = join(ROOT, "ops/bootstrap/lib/commun.sh");
const SCRIPTS = [
  "10-system.sh",
  "20-database.sh",
  "30-app.sh",
  "35-first-admin.sh",
  "40-service.sh",
  "50-nginx.sh",
  "60-verify.sh",
  "70-backups.sh",
  "clevones-backup.sh",
].map((name) => join(ROOT, "ops/bootstrap", name));

const read = (path) => readFileSync(join(ROOT, path), "utf8");

// Exécute du bash avec commun.sh chargé. Les secrets de test ne sortent pas du test.
function withCommun(snippet, env = {}) {
  return spawnSync("bash", ["-c", `set -euo pipefail; source "${COMMUN}"; ${snippet}`], {
    encoding: "utf8",
    env: { ...process.env, ...env },
  });
}

test("chaque script : syntaxe bash, set -euo pipefail, --help et --dry-run", () => {
  for (const script of SCRIPTS) {
    const text = readFileSync(script, "utf8");
    assert.match(text, /^#!\/usr\/bin\/env bash\n/, script);
    assert.match(text, /^set -euo pipefail$/m, script);
    assert.match(text, /--dry-run/, script);
    assert.equal(spawnSync("bash", ["-n", script]).status, 0, `bash -n ${script}`);
    const help = spawnSync("bash", [script, "--help"], { encoding: "utf8" });
    assert.equal(help.status, 0, `${script} --help`);
    assert.match(help.stdout, /Usage/);
    assert.ok((statSync(script).mode & 0o111) !== 0, `${script} exécutable`);
  }
});

test("une option inconnue arrête le script avec un message en français", () => {
  const run = spawnSync("bash", [SCRIPTS[0], "--inconnue"], { encoding: "utf8" });
  assert.notEqual(run.status, 0);
  assert.match(run.stderr, /ÉCHEC : option inconnue/);
});

test("30-app.sh exige un SHA complet de 40 caractères", () => {
  for (const sha of ["", "abc123", "main", "B68BA00".padEnd(40, "0")]) {
    const run = spawnSync("bash", [SCRIPTS[2], "--sha", sha || "x"], { encoding: "utf8" });
    assert.notEqual(run.status, 0, sha);
    assert.match(run.stderr, /SHA complet de 40 caractères/);
  }
});

test("env_ecrire / env_lire / env_supprimer : une seule ligne active, mode 600", () => {
  const dir = mkdtempSync(join(tmpdir(), "t094-env-"));
  try {
    const file = join(dir, ".env");
    writeFileSync(
      file,
      '# AUTH_SECRET="commentaire conservé"\nAUTH_SECRET=""\nAUTH_SECRET="doublon"\nCSP_REPORT_ONLY=1\n# CSP_REPORT_ONLY=""\nAPP_ORIGIN="http://x"\n',
    );
    const run = withCommun(
      `CLEVONES_VALEUR="valeur/avec+base64=" env_ecrire "${file}" AUTH_SECRET
       CLEVONES_VALEUR="1" env_ecrire "${file}" TRUSTED_PROXY_HOPS
       env_supprimer "${file}" CSP_REPORT_ONLY
       printf 'LU=%s\\n' "$(env_lire "${file}" AUTH_SECRET)"`,
    );
    assert.equal(run.status, 0, run.stderr);
    assert.match(run.stdout, /^LU=valeur\/avec\+base64=$/m);
    const text = readFileSync(file, "utf8");
    assert.equal(text.match(/^AUTH_SECRET=/gm).length, 1);
    assert.match(text, /^AUTH_SECRET="valeur\/avec\+base64="$/m);
    assert.match(text, /^# AUTH_SECRET="commentaire conservé"$/m);
    assert.match(text, /^TRUSTED_PROXY_HOPS="1"$/m);
    assert.doesNotMatch(text, /^CSP_REPORT_ONLY=/m);
    assert.match(text, /^# CSP_REPORT_ONLY=""$/m);
    assert.equal(statSync(file).mode & 0o777, 0o600);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("env_ecrire refuse un guillemet et n'affiche jamais la valeur en dry-run", () => {
  const dir = mkdtempSync(join(tmpdir(), "t094-env-"));
  try {
    const file = join(dir, ".env");
    writeFileSync(file, "");
    const bad = withCommun(`CLEVONES_VALEUR='a"b' env_ecrire "${file}" X`);
    assert.notEqual(bad.status, 0);
    const dry = withCommun(`DRY_RUN=1; CLEVONES_VALEUR="secret-de-test-123" env_ecrire "${file}" AUTH_SECRET`);
    assert.equal(dry.status, 0, dry.stderr);
    assert.doesNotMatch(dry.stdout + dry.stderr, /secret-de-test-123/);
    assert.match(dry.stdout, /18 caractères/);
    assert.equal(readFileSync(file, "utf8"), "");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("contrôles de secrets alignés sur startup-checks.ts", () => {
  const run = withCommun(`
    for v in "court" "ci-only-auth-secret-not-for-production-use" "test-aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa" "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"; do
      if auth_secret_valide "$v"; then echo "ACCEPTE_A_TORT $v"; fi
    done
    mfa_cle_valide "eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHg=" && echo "MFA_FAIBLE_ACCEPTEE"
    database_url_valide "postgresql://USER:PASSWORD@localhost:5432/x" && echo "URL_EXEMPLE_ACCEPTEE"
    database_url_valide "postgresql://clevones_app:0123abcd@127.0.0.1:5432/clevones_prod?schema=public" || echo "URL_VALIDE_REFUSEE"
    a="$(generer_auth_secret)"; m="$(generer_mfa_cle)"
    auth_secret_valide "$a" || echo "AUTH_GENERE_REFUSE"
    mfa_cle_valide "$m" || echo "MFA_GENEREE_REFUSEE"
    printf 'LONGUEURS %s %s\\n' "\${#a}" "\${#m}"
  `);
  assert.equal(run.status, 0, run.stderr);
  assert.doesNotMatch(run.stdout, /ACCEPTE_A_TORT|MFA_FAIBLE_ACCEPTEE|URL_EXEMPLE_ACCEPTEE|URL_VALIDE_REFUSEE|REFUSE/);
  assert.match(run.stdout, /^LONGUEURS 64 44$/m);
});

test("les secrets générés passent findWeakSecrets et le format MFA canonique", () => {
  const gen = withCommun('printf "%s\\n%s\\n" "$(generer_auth_secret)" "$(generer_mfa_cle)"');
  assert.equal(gen.status, 0, gen.stderr);
  const [auth, mfa] = gen.stdout.trim().split("\n");
  const check = spawnSync(
    process.execPath,
    [
      "--import",
      "tsx",
      "-e",
      "import('./lib/security/startup-checks.ts').then((mod) => { const m = mod.findWeakSecrets ? mod : mod.default; const w = m.findWeakSecrets(process.env); process.stdout.write(w.join(',')); })",
    ],
    {
      cwd: ROOT,
      encoding: "utf8",
      env: {
        ...process.env,
        AUTH_SECRET: auth,
        MFA_ENCRYPTION_KEY: mfa,
        DATABASE_URL: "postgresql://clevones_app:0123abcd@127.0.0.1:5432/clevones_prod?schema=public",
      },
    },
  );
  assert.equal(check.status, 0, check.stderr);
  assert.equal(check.stdout, "");
  assert.match(mfa, /^[A-Za-z0-9+/]{43}=$/);
});

test("Nginx : X-Forwarded-For écrasé, limites, tailles, pas de CSP ni de version", () => {
  const proxy = read("ops/nginx/clevones-proxy.conf");
  const site = read("ops/nginx/clevones.com.conf");
  const limits = read("ops/nginx/clevones-limits.conf");
  assert.match(proxy, /proxy_set_header X-Forwarded-For\s+\$remote_addr;/);
  assert.match(proxy, /proxy_set_header X-Real-IP\s+\$remote_addr;/);
  assert.match(proxy, /proxy_set_header Host\s+\$host;/);
  assert.match(proxy, /proxy_set_header X-Forwarded-Proto\s+\$scheme;/);
  for (const text of [proxy, site, limits]) {
    assert.doesNotMatch(text, /^\s*[^#\n]*proxy_add_x_forwarded_for/m);
    assert.doesNotMatch(text, /^\s*add_header\s+(Content-Security-Policy|Strict-Transport-Security)/im);
    assert.doesNotMatch(text, /^\s*proxy_cache\s/m);
  }
  assert.match(limits, /zone=clevones_auth:10m rate=10r\/m/);
  assert.match(limits, /zone=clevones_api:10m\s+rate=60r\/m/);
  assert.match(limits, /^server_tokens off;$/m);
  for (const path of ["= /admin/login", "^~ /admin/login/", "= /sign-in", "^~ /sign-in/", "^~ /api/"]) {
    assert.ok(site.includes(`location ${path} {`), path);
  }
  assert.match(site, /location = \/api\/portal\/documents \{[^}]*client_max_body_size 11m;/);
  assert.match(site, /location = \/api\/portal\/payments\/proof \{[^}]*client_max_body_size 6m;/);
  assert.match(site, /client_max_body_size 2m;/);
  assert.match(site, /server_name www\.clevones\.com;\s*return 301 \$scheme:\/\/clevones\.com\$request_uri;/);
  assert.match(site, /listen 80 default_server;[\s\S]*?return 444;/);
  assert.doesNotMatch(site, /listen 443/);
});

test("systemd : service applicatif durci, sauvegarde lancée depuis une copie root", () => {
  const web = read("ops/systemd/clevones-web.service");
  for (const line of [
    "User=clevones",
    "NoNewPrivileges=true",
    "ProtectSystem=strict",
    "ProtectHome=read-only",
    "PrivateTmp=true",
    "Restart=on-failure",
    "EnvironmentFile=/home/clevones/apps/clevones.com/.env",
    "ReadWritePaths=/home/clevones/apps/clevones.com/.data /home/clevones/apps/clevones.com/.next/cache",
    "CapabilityBoundingSet=",
    "WantedBy=multi-user.target",
  ]) {
    assert.ok(web.split("\n").includes(line), line);
  }
  assert.match(web, /--hostname 127\.0\.0\.1 --port 3000/);
  const backup = read("ops/systemd/clevones-backup.service");
  assert.match(backup, /^ExecStart=\/usr\/local\/lib\/clevones\/clevones-backup\.sh$/m);
  assert.doesNotMatch(backup, /EnvironmentFile|DATABASE_URL=/);
  assert.match(read("ops/systemd/clevones-backup.timer"), /^OnCalendar=\*-\*-\* 02:15:00 UTC$/m);
});

test("aucun script ne pose CSP_REPORT_ONLY ni un secret en clair", () => {
  for (const script of SCRIPTS) {
    const text = readFileSync(script, "utf8");
    assert.doesNotMatch(text, /env_ecrire[^\n]*CSP_REPORT_ONLY/);
    assert.doesNotMatch(text, /echo[^\n]*\$(mdp|jeton|valeur)\b/);
  }
  assert.match(read("ops/bootstrap/30-app.sh"), /env_supprimer "\$APP_ENV" "\$interdit"/);
});

test("le guide renvoie à des fichiers qui existent et suit l'ordre des scripts", () => {
  const guide = read("docs/deploy/NOUVEAU-SERVEUR.md");
  const refs = new Set(guide.match(/\bops\/[A-Za-z0-9_./-]+\.(?:sh|conf|service|timer|json)\b/g) || []);
  assert.ok(refs.size >= 10, "le guide cite les scripts");
  for (const ref of refs) {
    assert.ok(existsSync(join(ROOT, ref)), `référence absente : ${ref}`);
  }
  let last = -1;
  for (const name of ["10-system.sh", "20-database.sh", "30-app.sh", "35-first-admin.sh", "40-service.sh", "50-nginx.sh", "60-verify.sh", "70-backups.sh"]) {
    const at = guide.indexOf(`bash ops/bootstrap/${name}`);
    assert.ok(at > last, `ordre du guide : ${name}`);
    last = at;
  }
  assert.ok(existsSync(join(ROOT, "docs/deploy/FICHE-SERVEUR.md")));
});

test("ci-shellcheck : trouve les scripts et échoue clairement sans l'outil", () => {
  const files = findShellScripts();
  assert.ok(files.includes("ops/bootstrap/10-system.sh"));
  assert.ok(files.includes("ops/bootstrap/lib/commun.sh"));
  const missing = runShellcheck({ files, command: "shellcheck-absent-t094" });
  assert.equal(missing.ok, false);
  assert.match(missing.message, /SHELLCHECK_FAIL shellcheck est introuvable/);
  assert.equal(runShellcheck({ files: [] }).ok, false);
});

// --- T095 : variante AWS (--cloud=aws), Google Cloud par défaut inchangé ---------

test("commun.sh : fournisseur gcp par défaut, aws accepté, autre refusé", () => {
  const def = withCommun('valider_cloud; printf "%s" "$CLOUD"', { CLOUD_PROVIDER: "" });
  assert.equal(def.status, 0, def.stderr);
  assert.equal(def.stdout, "gcp");
  const aws = withCommun('valider_cloud; printf "%s" "$CLOUD"', { CLOUD_PROVIDER: "aws" });
  assert.equal(aws.stdout, "aws");
  const bad = withCommun("valider_cloud", { CLOUD_PROVIDER: "azure" });
  assert.notEqual(bad.status, 0);
  assert.match(bad.stderr, /fournisseur inconnu : « azure »/);
});

test("10-system.sh : options --cloud et --acces contrôlées avant toute action", () => {
  const cas = [
    [["--cloud=azure"], /fournisseur inconnu/],
    [["--cloud", "gcp", "--acces", "ssm"], /sur GCP, seul « ssh »/],
    [["--cloud=aws", "--acces", "telnet"], /--acces attend ssm ou ssh/],
    [["--cloud=aws", "--ssh-depuis", "203.0.113.7/32"], /--ssh-depuis n'a pas de sens avec --acces ssm/],
  ];
  for (const [args, attendu] of cas) {
    const run = spawnSync("bash", [SCRIPTS[0], ...args], { encoding: "utf8" });
    assert.notEqual(run.status, 0, args.join(" "));
    assert.match(run.stderr, attendu, args.join(" "));
  }
  const text = readFileSync(SCRIPTS[0], "utf8");
  // GCP : comportement historique (plage IAP exemptée dans fail2ban, SSH dans ufw).
  assert.match(text, /\[\[ "\$CLOUD" == "gcp" \]\] && ignorer="\$\{ignorer\} 35\.235\.240\.0\/20"/);
  assert.match(text, /lancer ufw allow 22\/tcp/);
  // AWS + Session Manager : aucune ouverture SSH dans ufw.
  assert.match(text, /if \[\[ "\$acces" == "ssm" \]\]; then\n\s+# Retire une éventuelle ouverture SSH/);
});

test("70-backups.sh : bucket S3 sans point, --region réservé à AWS", () => {
  const dir = mkdtempSync(join(tmpdir(), "t095-"));
  try {
    const cle = join(dir, "cle.asc");
    writeFileSync(cle, "-----BEGIN PGP PUBLIC KEY BLOCK-----\n");
    const script = SCRIPTS[7];
    const point = spawnSync("bash", [script, "--cloud=aws", "--bucket", "clevones.sauvegardes", "--cle-publique", cle], { encoding: "utf8" });
    assert.notEqual(point.status, 0);
    assert.match(point.stderr, /nom de bucket S3 invalide/);
    const region = spawnSync("bash", [script, "--bucket", "clevones-sauvegardes", "--region", "eu-west-3", "--cle-publique", cle], { encoding: "utf8" });
    assert.notEqual(region.status, 0);
    assert.match(region.stderr, /--region ne s'utilise qu'avec --cloud=aws/);
    const mauvaise = spawnSync("bash", [script, "--cloud=aws", "--bucket", "clevones-sauvegardes", "--region", "paris", "--cle-publique", cle], { encoding: "utf8" });
    assert.notEqual(mauvaise.status, 0);
    assert.match(mauvaise.stderr, /région AWS comme eu-west-3/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("clevones-backup.sh : S3 par rôle d'instance, sans AWS CLI ni secret en argument", () => {
  const text = readFileSync(SCRIPTS[8], "utf8");
  assert.match(text, /FOURNISSEUR="gcp"/, "Google Cloud reste le défaut d'un backup.conf existant");
  assert.match(text, /--aws-sigv4 "aws:amz:\$\{REGION\}:s3"/);
  assert.match(text, /-K "\$\{travail\}\/curl-aws"/, "identifiants dans un fichier de configuration curl");
  assert.match(text, /X-aws-ec2-metadata-token-ttl-seconds/, "IMDSv2");
  assert.doesNotMatch(text, /^\s*aws\s/m, "pas d'AWS CLI");
  assert.doesNotMatch(text, /--user\b|-u "\$|AWS_SECRET_ACCESS_KEY=/, "aucun identifiant en argument");
  assert.match(text, /LECTURE_REFUSEE_OK/);
  assert.match(text, /storage\.googleapis\.com\/upload\/storage\/v1\/b\/\$\{BUCKET\}/, "envoi GCS inchangé");
});

test("ops/aws : politiques minimales et cycle de vie équivalent à Cloud Storage", () => {
  const json = (p) => JSON.parse(read(p));
  const ecriture = json("ops/aws/politique-ecriture-sauvegardes.json");
  assert.equal(ecriture.Statement.length, 1);
  assert.deepEqual([...ecriture.Statement[0].Action].sort(), ["s3:AbortMultipartUpload", "s3:PutObject"]);
  assert.equal(ecriture.Statement[0].Resource, "arn:aws:s3:::BUCKET_A_RENSEIGNER/clevones.com/*");
  const bucket = json("ops/aws/politique-bucket-sauvegardes.json");
  assert.equal(bucket.Statement[0].Effect, "Deny");
  assert.equal(bucket.Statement[0].Condition.Bool["aws:SecureTransport"], "false");
  const confiance = json("ops/aws/role-confiance-ec2.json");
  assert.deepEqual(confiance.Statement[0].Principal, { Service: "ec2.amazonaws.com" });
  const gcs = json("ops/gcs/sauvegardes-cycle-de-vie.json").lifecycle.rule;
  const s3 = json("ops/aws/sauvegardes-cycle-de-vie.json").Rules;
  assert.equal(s3[0].Expiration.Days, gcs.find((r) => r.condition.age).condition.age);
  assert.equal(s3[0].NoncurrentVersionExpiration.NoncurrentDays, gcs.find((r) => r.condition.daysSinceNoncurrentTime).condition.daysSinceNoncurrentTime);
  assert.ok(s3.every((r) => r.Status === "Enabled"));
  json("ops/aws/cloudwatch-agent-disque.json");
});

test("guide AWS : Paid plan, références existantes, --cloud=aws aux étapes 2 et 10", () => {
  const guide = read("docs/deploy/NOUVEAU-SERVEUR-AWS.md");
  for (const ref of new Set(guide.match(/\bops\/[A-Za-z0-9_./-]+\.(?:sh|conf|service|timer|json)\b/g) || [])) {
    assert.ok(existsSync(join(ROOT, ref)), `référence absente : ${ref}`);
  }
  assert.match(guide, /Choisissez \*Paid plan\*/);
  assert.match(guide, /sudo bash ops\/bootstrap\/10-system\.sh --cloud=aws\n/);
  assert.match(guide, /sudo bash ops\/bootstrap\/70-backups\.sh --cloud=aws --bucket/);
  assert.match(guide, /HttpTokens=required/);
  assert.match(guide, /AmazonSSMManagedInstanceCore/);
  for (const etape of ["Étape 0", "Étape 1", "Étapes 2 à 9", "Étape 10", "Étape 11", "Étape 12"]) {
    assert.ok(guide.includes(`## ${etape}`), etape);
  }
  assert.doesNotMatch(guide, /postgres(?:ql)?:\/\/[^\s`]*:[^\s`]*@/);
  assert.match(read("docs/deploy/NOUVEAU-SERVEUR.md"), /NOUVEAU-SERVEUR-AWS\.md/);
});
