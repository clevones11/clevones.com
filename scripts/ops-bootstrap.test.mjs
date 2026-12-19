// Tests des scripts d'installation du serveur (T094) : syntaxe, contrat
// (--help, --dry-run, set -euo pipefail), fonctions .env et secrets de
// ops/bootstrap/lib/commun.sh, configuration Nginx et systemd, guide.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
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

test("30-app.sh supprime les drapeaux de l'ancienne console X200 au lieu de les écrire (T107)", () => {
  const text = read("ops/bootstrap/30-app.sh");
  assert.doesNotMatch(text, /env_ecrire[^\n]*drapeau/);
  const boucle = text.slice(text.indexOf("for interdit in"), text.indexOf("; do", text.indexOf("for interdit in")));
  for (const drapeau of ["X200_CONTROL_ACTIONS_ENABLED", "X200_HUMAN_ACTIONS_ENABLED", "X200_PRODUCTION_ACTIONS_ENABLED"]) {
    assert.ok(boucle.includes(drapeau), drapeau);
  }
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

// --- Étape 7/9 : /run/sshd et activation par socket (Ubuntu 24.04) -------------

// Faux sshd et systemctl : sshd -t échoue comme le vrai si le dossier de
// séparation de privilèges manque ; systemctl note ses appels dans un journal.
function fauxSsh(dir) {
  const bin = join(dir, "bin");
  mkdirSync(bin);
  writeFileSync(
    join(bin, "sshd"),
    `#!/usr/bin/env bash
[[ "$1" == "-t" ]] || exit 2
if [[ ! -d "$FAUX_PRIVSEP" ]]; then echo "Missing privilege separation directory: $FAUX_PRIVSEP" >&2; exit 255; fi
if [[ -n "\${FAUX_SSHD_ERREUR:-}" ]]; then echo "$FAUX_SSHD_ERREUR" >&2; exit 255; fi
exit 0
`,
    { mode: 0o755 },
  );
  writeFileSync(
    join(bin, "systemctl"),
    `#!/usr/bin/env bash
printf '%s\\n' "$*" >> "$FAUX_JOURNAL"
case "$*" in
  "is-active --quiet ssh.service") [[ "$FAUX_SERVICE" == active ]] ;;
  "is-active --quiet ssh.socket") [[ "$FAUX_SOCKET" == active ]] ;;
  "reload ssh.service") [[ "$FAUX_SERVICE" == active ]] || { echo "ssh.service is not active, cannot reload." >&2; exit 1; } ;;
  *) exit 1 ;;
esac
`,
    { mode: 0o755 },
  );
  return bin;
}

function appliquerSsh({ service, socket, erreur = "" }) {
  const dir = mkdtempSync(join(tmpdir(), "sshd-"));
  const privsep = join(dir, "run", "sshd");
  const journal = join(dir, "systemctl.log");
  writeFileSync(journal, "");
  const bin = fauxSsh(dir);
  const run = withCommun(`appliquer_config_ssh "${privsep}"`, {
    PATH: `${bin}:${process.env.PATH}`,
    FAUX_PRIVSEP: privsep,
    FAUX_JOURNAL: journal,
    FAUX_SERVICE: service,
    FAUX_SOCKET: socket,
    FAUX_SSHD_ERREUR: erreur,
  });
  const result = {
    run,
    appels: readFileSync(journal, "utf8").trim().split("\n").filter(Boolean),
    privsepMode: existsSync(privsep) ? statSync(privsep).mode & 0o777 : null,
  };
  rmSync(dir, { recursive: true, force: true });
  return result;
}

test("appliquer_config_ssh : crée /run/sshd avant sshd -t, sans recharger un ssh.service inactif", () => {
  const { run, appels, privsepMode } = appliquerSsh({ service: "inactive", socket: "active" });
  assert.equal(run.status, 0, run.stderr);
  assert.equal(privsepMode, 0o755);
  assert.match(run.stdout, /sshd -t : configuration SSH valide/);
  assert.match(run.stdout, /activation par socket/);
  assert.deepEqual(appels, ["is-active --quiet ssh.service", "is-active --quiet ssh.socket"]);
});

test("appliquer_config_ssh : recharge ssh.service quand il tourne", () => {
  const { run, appels } = appliquerSsh({ service: "active", socket: "active" });
  assert.equal(run.status, 0, run.stderr);
  assert.ok(appels.includes("reload ssh.service"), appels.join(" | "));
  assert.match(run.stdout, /ssh\.service rechargé/);
});

test("appliquer_config_ssh : ni service ni socket actifs, avertit sans échouer", () => {
  const { run, appels } = appliquerSsh({ service: "inactive", socket: "inactive" });
  assert.equal(run.status, 0, run.stderr);
  assert.ok(!appels.includes("reload ssh.service"));
  assert.match(run.stderr, /ni ssh\.service ni ssh\.socket ne sont actifs/);
});

test("appliquer_config_ssh : configuration refusée, message de sshd affiché, rien rechargé", () => {
  const { run, appels } = appliquerSsh({
    service: "active",
    socket: "active",
    erreur: "/etc/ssh/sshd_config.d/50-autre.conf line 3: Bad configuration option: Foo",
  });
  assert.notEqual(run.status, 0);
  assert.deepEqual(appels, [], "aucun appel à systemctl");
  assert.match(run.stderr, /sshd -t : \/etc\/ssh\/sshd_config\.d\/50-autre\.conf line 3: Bad configuration option: Foo/);
  assert.match(run.stderr, /Rien n'a été rechargé/);
  assert.match(run.stderr, /d'un autre fichier de \/etc\/ssh\/sshd_config/);
  assert.doesNotMatch(run.stderr, /Supprimez/, "ne conseille plus de supprimer le durcissement");
});

test("10-system.sh : /run/sshd créé avant sshd -t et sshd -T, plus de try-reload-or-restart", () => {
  const text = readFileSync(SCRIPTS[0], "utf8");
  const appel = text.indexOf("appliquer_config_ssh /run/sshd");
  assert.ok(appel > 0, "étape 7 passe par appliquer_config_ssh");
  assert.ok(appel < text.indexOf("$(sshd -T 2>/dev/null"), "avant sshd -T");
  assert.doesNotMatch(text, /^\s*sshd -t\b/m, "pas de sshd -t direct");
  assert.doesNotMatch(text, /try-reload-or-restart ssh/);
  assert.doesNotMatch(text, /Supprimez \/etc\/ssh\/sshd_config\.d\/10-clevones-hardening\.conf puis relancez/);
  const commun = readFileSync(COMMUN, "utf8");
  const fonction = commun.slice(commun.indexOf("appliquer_config_ssh() {"));
  assert.ok(fonction.indexOf('install -d -m 0755 "$privsep"') < fonction.indexOf("sshd -t"), "dossier avant le test");
});

test("10-system.sh : avec Session Manager, pas d'invitation à tester une connexion SSH", () => {
  const text = readFileSync(SCRIPTS[0], "utf8");
  const message = text.indexOf("Vérifiez MAINTENANT depuis votre ordinateur qu'une NOUVELLE connexion SSH fonctionne");
  assert.ok(message > 0);
  const avant = text.slice(0, message).split("\n").slice(-2)[0];
  assert.match(avant, /^\s*if \[\[ "\$acces" == "ssh" \]\]; then$/, "message réservé à l'accès SSH");
});

// fs.protected_regular (actif sur Ubuntu) interdit à root d'ouvrir en écriture,
// dans /tmp (partagé, sticky), un fichier appartenant à un autre utilisateur.
test("30-app.sh : journal d'essai dans un dossier privé de root, sans chown", () => {
  const text = readFileSync(SCRIPTS[2], "utf8");
  const bloc = text.slice(text.indexOf('dossier_essai="$(mktemp -d)"'), text.indexOf("pid_essai=$!"));
  assert.ok(bloc.length > 0, "dossier privé créé par mktemp -d");
  assert.match(bloc, /^\s*journal="\$\{dossier_essai\}\/essai\.log"$/m);
  assert.match(bloc, /sudo -u "\$CLEVONES_USER"[^\n]*>"\$journal" 2>&1 &$/m, "root ouvre le journal, l'essai hérite du descripteur");
  assert.doesNotMatch(text, /chown[^\n]*\$journal/, "aucun chown du journal");
  assert.doesNotMatch(text, /journal="\$\(mktemp\)"/, "plus de fichier directement dans /tmp");
  assert.match(text, /trap '[^']*rm -f "\$journal"; rmdir "\$dossier_essai"/, "nettoyage du dossier");
});

// --- 50-nginx.sh : contrôles sur le Nginx local et relance après Certbot ------

// Fichier de site tel que « certbot --nginx … --redirect » le laisse
// (forme habituelle de Certbot, abrégée).
const SITE_CERTBOT = `server {
    listen 80 default_server;
    listen [::]:80 default_server;
    server_name _;
    return 444;
}

server {
    server_name www.clevones.com;
    return 301 $scheme://clevones.com$request_uri;

    listen [::]:443 ssl; # managed by Certbot
    listen 443 ssl; # managed by Certbot
    ssl_certificate /etc/letsencrypt/live/clevones.com/fullchain.pem; # managed by Certbot
    ssl_certificate_key /etc/letsencrypt/live/clevones.com/privkey.pem; # managed by Certbot
    include /etc/letsencrypt/options-ssl-nginx.conf; # managed by Certbot
    ssl_dhparam /etc/letsencrypt/ssl-dhparams.pem; # managed by Certbot
}

server {
    server_name clevones.com;
    location / {
        proxy_pass http://127.0.0.1:3000;
    }

    listen [::]:443 ssl ipv6only=on; # managed by Certbot
    listen 443 ssl; # managed by Certbot
    ssl_certificate /etc/letsencrypt/live/clevones.com/fullchain.pem; # managed by Certbot
    ssl_certificate_key /etc/letsencrypt/live/clevones.com/privkey.pem; # managed by Certbot
}

server {
    if ($host = clevones.com) {
        return 301 https://$host$request_uri;
    } # managed by Certbot

    listen 80;
    listen [::]:80;
    server_name clevones.com;
    return 404; # managed by Certbot
}
`;

function siteNginx(prepare, forcer = 0) {
  const dir = mkdtempSync(join(tmpdir(), "nginx-"));
  const dest = join(dir, "sites-available.conf");
  const lien = join(dir, "sites-enabled.conf");
  const src = join(ROOT, "ops/nginx/clevones.com.conf");
  prepare({ dest, lien });
  const run = withCommun(`installer_site_nginx "${src}" "${dest}" "${lien}" ${forcer}`);
  const result = {
    run,
    contenu: existsSync(dest) ? readFileSync(dest, "utf8") : null,
    sauvegardes: spawnSync("bash", ["-c", `ls "${dir}" | grep -c '\\.bak-' || true`], { encoding: "utf8" }).stdout.trim(),
    depot: readFileSync(src, "utf8"),
  };
  rmSync(dir, { recursive: true, force: true });
  return result;
}

test("installer_site_nginx : relancé après Certbot, garde les blocs HTTPS intacts", () => {
  const { run, contenu, sauvegardes } = siteNginx(({ dest, lien }) => {
    writeFileSync(dest, SITE_CERTBOT);
    spawnSync("ln", ["-s", dest, lien]);
  });
  assert.equal(run.status, 0, run.stderr);
  assert.equal(contenu, SITE_CERTBOT, "fichier inchangé, octet pour octet");
  assert.equal(sauvegardes, "0");
  assert.match(run.stdout, /sert déjà HTTPS \(Certbot\) : laissé tel quel/);
});

test("installer_site_nginx : HTTPS reconnu même sans la marque de Certbot", () => {
  const sansMarque = SITE_CERTBOT.replaceAll(/ # managed by Certbot/g, "").replace(/ +\} # managed by Certbot/, "    }");
  assert.doesNotMatch(sansMarque, /managed by Certbot/);
  const { run, contenu } = siteNginx(({ dest }) => writeFileSync(dest, sansMarque));
  assert.equal(run.status, 0, run.stderr);
  assert.equal(contenu, sansMarque);
  const repo = withCommun(`site_nginx_en_https "${join(ROOT, "ops/nginx/clevones.com.conf")}" && echo HTTPS || echo HTTP`);
  assert.equal(repo.stdout.trim(), "HTTP", "la version du dépôt (commentaires compris) reste HTTP");
});

test("installer_site_nginx : site HTTP mis à jour ; --forcer remplace HTTPS avec sauvegarde", () => {
  const http = siteNginx(({ dest }) => writeFileSync(dest, "# ancienne version HTTP\nserver { listen 80; }\n"));
  assert.equal(http.run.status, 0, http.run.stderr);
  assert.equal(http.contenu, http.depot);
  assert.equal(http.sauvegardes, "1");
  const force = siteNginx(({ dest }) => writeFileSync(dest, SITE_CERTBOT), 1);
  assert.equal(force.run.status, 0, force.run.stderr);
  assert.equal(force.contenu, force.depot);
  assert.equal(force.sauvegardes, "1", "HTTPS sauvegardé avant remplacement");
  assert.match(force.run.stderr, /relancez certbot ensuite/);
});

test("installer_site_nginx : refuse si sites-enabled contient un fichier ordinaire", () => {
  const { run, contenu } = siteNginx(({ dest, lien }) => {
    writeFileSync(dest, "server { listen 80; }\n");
    writeFileSync(lien, SITE_CERTBOT);
  });
  assert.notEqual(run.status, 0);
  assert.match(run.stderr, /est un fichier ordinaire, pas un lien/);
  assert.equal(contenu, "server { listen 80; }\n", "rien d'écrit");
});

// Faux curl : un nom sans --resolve part vers « l'ancien serveur » (404),
// comme avant la bascule DNS ; 127.0.0.1 répond selon le mode du site.
function controlesNginx(modeSite, modeControles) {
  const dir = mkdtempSync(join(tmpdir(), "curl-"));
  const bin = join(dir, "bin");
  mkdirSync(bin);
  const journal = join(dir, "curl.log");
  writeFileSync(journal, "");
  writeFileSync(
    join(bin, "curl"),
    `#!/usr/bin/env bash
printf '%s\\n' "$*" >> "$FAUX_JOURNAL"
url="" format="" entetes=0 host="" resolus=" "
while [[ $# -gt 0 ]]; do
  case "$1" in
    -w) format="$2"; shift 2 ;;
    -H) host="\${2#Host: }"; shift 2 ;;
    --resolve) resolus+="\${2%:127.0.0.1} "; shift 2 ;;
    --max-time|-o) shift 2 ;;
    -sI) entetes=1; shift ;;
    -s) shift ;;
    http*) url="$1"; shift ;;
    *) shift ;;
  esac
done
schema="\${url%%://*}"; reste="\${url#*://}"; nom="\${reste%%/*}"; chemin="/\${reste#*/}"
port=80; [[ "$schema" == https ]] && port=443
code=000 redir="" sortie=0
if [[ "$nom" != 127.0.0.1 && "$resolus" != *" \${nom}:\${port} "* ]]; then
  code=404
elif [[ "$nom" == 127.0.0.1 ]]; then
  sortie=52  # hôte inconnu : Nginx ferme la connexion (444)
elif [[ "$FAUX_SITE" == http && "$schema" == https ]]; then
  sortie=7   # pas de HTTPS avant Certbot
elif [[ "$nom" == www.clevones.com ]]; then
  code=301; redir="\${schema}://clevones.com\${chemin}"
elif [[ "$FAUX_SITE" == https && "$schema" == http ]]; then
  code=301; redir="https://clevones.com\${chemin}"
else
  code=200
fi
if [[ "$entetes" -eq 1 ]]; then [[ "$sortie" -eq 0 ]] && printf 'HTTP/1.1 %s X\\r\\nServer: nginx\\r\\n\\r\\n' "$code"; exit "$sortie"; fi
# Comme le vrai curl, -w s'affiche même quand la connexion échoue (000).
out="\${format//%\\{http_code\\}/$code}"; printf '%s' "\${out//%\\{redirect_url\\}/$redir}"
exit "$sortie"
`,
    { mode: 0o755 },
  );
  const run = withCommun(`controles_nginx_locaux ${modeControles}`, {
    PATH: `${bin}:${process.env.PATH}`,
    FAUX_JOURNAL: journal,
    FAUX_SITE: modeSite,
    NGINX_ESSAIS: "1",
  });
  const appels = readFileSync(journal, "utf8");
  rmSync(dir, { recursive: true, force: true });
  return { run, appels };
}

test("controles_nginx_locaux : avant Certbot, HTTP sur 127.0.0.1 par --resolve, jamais par le DNS", () => {
  const { run, appels } = controlesNginx("http", "http");
  assert.equal(run.status, 0, run.stderr + run.stdout);
  assert.match(run.stdout, /http:\/\/clevones\.com\/health 200/);
  assert.match(run.stdout, /www → domaine nu : 301 http:\/\/clevones\.com\/a-propos\?x=1/);
  assert.match(appels, /--resolve clevones\.com:80:127\.0\.0\.1 .*http:\/\/clevones\.com\/health/);
  assert.doesNotMatch(appels, /https:/, "aucune requête HTTPS avant Certbot");
});

test("controles_nginx_locaux : après Certbot, HTTPS vérifié et redirection HTTP → HTTPS", () => {
  const { run, appels } = controlesNginx("https", "https");
  assert.equal(run.status, 0, run.stderr + run.stdout);
  assert.match(run.stdout, /https:\/\/clevones\.com\/health 200/);
  assert.match(run.stdout, /HTTP → HTTPS : 301 https:\/\/clevones\.com\/health/);
  assert.match(run.stdout, /www → domaine nu : 301 https:\/\/clevones\.com\/a-propos\?x=1/);
  assert.match(appels, /--resolve clevones\.com:443:127\.0\.0\.1 .*https:\/\/clevones\.com\/health/);
});

test("controles_nginx_locaux : les contrôles HTTP échouent sur un site passé en HTTPS", () => {
  const { run } = controlesNginx("https", "http");
  assert.notEqual(run.status, 0);
  assert.match(run.stderr, /servi par le Nginx local \(127\.0\.0\.1, sans DNS\), répond 301 au lieu de 200/);
});

test("50-nginx.sh : site installé par installer_site_nginx, contrôles selon le mode du site", () => {
  const text = readFileSync(SCRIPTS[5], "utf8");
  assert.match(text, /^installer_site_nginx "\$\{NGINX_SRC\}\/clevones\.com\.conf" "\$SITE_DEST" "\$SITE_LIEN" "\$forcer"$/m);
  assert.match(text, /if site_nginx_en_https "\$SITE_DEST"; then mode_site="https"; else mode_site="http"; fi/);
  assert.match(text, /^controles_nginx_locaux "\$mode_site"$/m);
  assert.doesNotMatch(text, /curl[^\n]*-H 'Host: clevones\.com'/, "plus de contrôle par en-tête Host seul");
});
