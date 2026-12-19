#!/usr/bin/env bash
# Étape 4 du guide docs/deploy/NOUVEAU-SERVEUR.md — application.
# Récupère un SHA précis de clevones11/clevones.com, complète .env (secrets
# générés sur place, jamais affichés), installe les dépendances, applique les
# migrations, construit, puis vérifie /health.
# Relancé avec un autre SHA, il sert aussi aux mises à jour (sauvegarde locale
# de la base avant les migrations, arrêt puis redémarrage du service).
set -euo pipefail
umask 077

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=ops/bootstrap/lib/commun.sh
source "${SCRIPT_DIR}/lib/commun.sh"

usage() {
  cat <<'EOF'
Usage : sudo bash ops/bootstrap/30-app.sh --sha <SHA complet de 40 caractères> [options]

  --sha SHA              commit à déployer (obligatoire, jamais « le dernier main » implicite)
  --autoriser-hors-main  accepte un commit qui n'est pas dans l'historique de main
  --dry-run              affiche ce qui serait fait, ne modifie rien
  -h, --help             cette aide

Le SHA se lit sur https://github.com/clevones11/clevones.com/commits/main
(bouton « copier le SHA complet »).
EOF
}

sha=""
hors_main=0
while [[ $# -gt 0 ]]; do
  case "$1" in
    --sha) sha="${2:?valeur manquante}"; shift 2 ;;
    --autoriser-hors-main) hors_main=1; shift ;;
    --dry-run) DRY_RUN=1; shift ;;
    -h|--help) usage; exit 0 ;;
    *) usage >&2; echec "option inconnue : $1" ;;
  esac
done

[[ "$sha" =~ ^[0-9a-f]{40}$ ]] || { usage >&2; echec "--sha doit être un SHA complet de 40 caractères hexadécimaux (minuscules)"; }

exiger_root "$@"
exiger_ubuntu_2404
exiger_commande node "Lancez d'abord : sudo bash ops/bootstrap/10-system.sh"
exiger_commande npm "Lancez d'abord : sudo bash ops/bootstrap/10-system.sh"
exiger_commande git "Lancez d'abord : sudo bash ops/bootstrap/10-system.sh"
id "$CLEVONES_USER" >/dev/null 2>&1 || echec "utilisateur ${CLEVONES_USER} absent. Lancez d'abord 10-system.sh"
[[ -f "$APP_ENV" ]] || echec "${APP_ENV} absent. Lancez d'abord : sudo bash ops/bootstrap/20-database.sh"
database_url_valide "$(env_lire "$APP_ENV" DATABASE_URL)" || echec "DATABASE_URL absent ou d'exemple dans .env. Lancez d'abord : sudo bash ops/bootstrap/20-database.sh"
[[ "$DRY_RUN" -eq 1 ]] && info "MODE DRY-RUN : aucune modification ne sera faite."

# Commande git exécutée par l'utilisateur applicatif, dans le dossier de l'app.
git_app() {
  sudo -u "$CLEVONES_USER" -H git -C "$APP_DIR" "$@"
}

mise_a_jour=0
if systemctl is-active --quiet clevones-web 2>/dev/null; then
  mise_a_jour=1
fi

# --- 1. Code ------------------------------------------------------------------
etape "1/6 Code source : ${sha}"
if [[ ! -d "${APP_DIR}/.git" ]]; then
  # « git init » plutôt que « git clone » : le dossier contient déjà .env.
  lancer git_app init -q
  lancer git_app remote add origin "$REPO_URL"
else
  distant="$(git_app remote get-url origin)"
  [[ "$distant" == "$REPO_URL" ]] || echec "le dépôt local pointe vers ${distant} au lieu de ${REPO_URL}"
  ok "dépôt déjà initialisé"
fi
if [[ "$DRY_RUN" -eq 0 ]]; then
  git_app fetch -q origin '+refs/heads/main:refs/remotes/origin/main'
  if ! git_app cat-file -e "${sha}^{commit}" 2>/dev/null; then
    git_app fetch -q origin "$sha" || echec "commit ${sha} introuvable sur GitHub. Vérifiez le SHA copié."
  fi
  if [[ "$hors_main" -eq 0 ]] && ! git_app merge-base --is-ancestor "$sha" refs/remotes/origin/main; then
    echec "le commit ${sha} n'est pas dans l'historique de main. Déployez un commit fusionné (ou --autoriser-hors-main en connaissance de cause)."
  fi
  if git_app rev-parse -q --verify HEAD >/dev/null && [[ -n "$(git_app status --porcelain --untracked-files=no)" ]]; then
    echec "des fichiers suivis ont été modifiés à la main dans ${APP_DIR} (git status). Rien n'est écrasé : examinez-les d'abord."
  fi
else
  info "[dry-run] git fetch origin main, vérifier que ${sha} est dans main"
fi

if [[ "$mise_a_jour" -eq 1 ]]; then
  etape "Mise à jour d'un service en marche : sauvegarde locale de la base, puis arrêt"
  # Script pris dans la copie d'installation (celle qui contient ce fichier),
  # jamais dans le dossier de l'application : root n'exécute pas un fichier
  # modifiable par l'utilisateur clevones.
  lancer bash "${SCRIPT_DIR}/../../scripts/backup-postgres.sh" --backup-root "$BACKUP_ROOT" --dbname "$DB_NAME"
  lancer systemctl stop clevones-web
  avert "le site est indisponible jusqu'à la fin de ce script (quelques minutes)"
fi

lancer git_app -c advice.detachedHead=false checkout -q --detach "$sha"
if [[ "$DRY_RUN" -eq 0 ]]; then
  [[ "$(git_app rev-parse HEAD)" == "$sha" ]] || echec "HEAD ne correspond pas à ${sha} après checkout"
  ok "HEAD = $(git_app log -1 --format='%h %s')"
fi

# --- 2. .env ------------------------------------------------------------------
etape "2/6 Fichier .env (valeurs secrètes jamais affichées)"
if [[ "$DRY_RUN" -eq 0 ]]; then
  [[ -f "${APP_DIR}/.env.example" ]] || echec ".env.example absent du commit ${sha}"
  # Ajoute les clés de .env.example absentes de .env (valeurs d'exemple, sans secret).
  ajouts="$(awk '
    FNR == NR { if (match($0, /^[[:space:]]*(export[[:space:]]+)?[A-Z][A-Z0-9_]*=/)) { k = $0; sub(/^[[:space:]]*(export[[:space:]]+)?/, "", k); sub(/=.*/, "", k); vu[k] = 1 } next }
    /^[A-Z][A-Z0-9_]*=/ { k = $0; sub(/=.*/, "", k); if (!(k in vu)) print }
  ' "$APP_ENV" "${APP_DIR}/.env.example")"
  if [[ -n "$ajouts" ]]; then
    {
      printf '\n# Ajouté depuis .env.example (%s)\n' "$(date -u +%Y-%m-%dT%H:%MZ)"
      printf '%s\n' "$ajouts"
    } >> "$APP_ENV"
    ok "$(printf '%s\n' "$ajouts" | wc -l) clé(s) ajoutée(s) depuis .env.example"
  fi
fi

valeur="$(env_lire "$APP_ENV" AUTH_SECRET)"
if [[ -z "$valeur" ]]; then
  CLEVONES_VALEUR="$(generer_auth_secret)" env_ecrire "$APP_ENV" AUTH_SECRET
  ok "AUTH_SECRET généré (openssl rand -base64 48, 64 caractères)"
elif auth_secret_valide "$valeur"; then
  ok "AUTH_SECRET présent et valide (${#valeur} caractères), conservé"
else
  echec "AUTH_SECRET présent mais faible. Supprimez sa ligne dans ${APP_ENV} (sudo -u ${CLEVONES_USER} nano ${APP_ENV}) puis relancez : un nouveau sera généré."
fi

valeur="$(env_lire "$APP_ENV" MFA_ENCRYPTION_KEY)"
if [[ -z "$valeur" ]]; then
  CLEVONES_VALEUR="$(generer_mfa_cle)" env_ecrire "$APP_ENV" MFA_ENCRYPTION_KEY
  ok "MFA_ENCRYPTION_KEY générée (openssl rand -base64 32, 32 octets)"
elif mfa_cle_valide "$valeur"; then
  ok "MFA_ENCRYPTION_KEY présente et valide, conservée (la changer forcerait un ré-enrôlement MFA)"
else
  echec "MFA_ENCRYPTION_KEY présente mais invalide. Si aucun compte n'a encore activé la MFA, supprimez sa ligne puis relancez ; sinon, voir docs/ADMIN_MFA.md."
fi
unset valeur

CLEVONES_VALEUR="production" env_ecrire "$APP_ENV" NODE_ENV
CLEVONES_VALEUR="$APP_ORIGIN_PROD" env_ecrire "$APP_ENV" APP_ORIGIN
CLEVONES_VALEUR="1" env_ecrire "$APP_ENV" TRUSTED_PROXY_HOPS
if [[ -z "$(env_lire "$APP_ENV" EMAIL_PROVIDER)" ]]; then
  CLEVONES_VALEUR="console" env_ecrire "$APP_ENV" EMAIL_PROVIDER
fi
# Interdits en production : CSP non bloquante, confiance aveugle dans X-Real-IP,
# création d'admin laissée ouverte, MFA simulée. Les drapeaux de l'ancienne
# console X200 (retirée par T107) sont supprimés : ils n'ont plus d'effet.
for interdit in CSP_REPORT_ONLY TRUST_X_REAL_IP ALLOW_ADMIN_CREATE_IN_PRODUCTION X200_PRIVILEGED_MFA_MOCK X200_FORCE_MERGE_ADAPTER_MOCK \
  X200_CONTROL_ACTIONS_ENABLED X200_HUMAN_ACTIONS_ENABLED X200_PRODUCTION_ACTIONS_ENABLED; do
  env_supprimer "$APP_ENV" "$interdit"
done
if [[ "$DRY_RUN" -eq 0 ]]; then
  chown "${CLEVONES_USER}:${CLEVONES_USER}" "$APP_ENV"
  chmod 600 "$APP_ENV"
  ok "NODE_ENV=production, APP_ORIGIN=${APP_ORIGIN_PROD}, TRUSTED_PROXY_HOPS=1, EMAIL_PROVIDER=$(env_lire "$APP_ENV" EMAIL_PROVIDER), CSP_REPORT_ONLY absent"
fi

# --- 3. Dépendances -----------------------------------------------------------
etape "3/6 Dépendances (npm ci)"
en_tant_que_app "npm ci --include=dev --no-audit --no-fund"

# --- 4. Migrations ------------------------------------------------------------
etape "4/6 Migrations de la base (prisma migrate deploy)"
en_tant_que_app "npx prisma migrate deploy"

# --- 5. Construction ----------------------------------------------------------
etape "5/6 Construction (npm run build)"
info "Compter 3 à 10 minutes. En cas d'arrêt « Killed » : mémoire insuffisante (voir guide, étape 1)."
en_tant_que_app "npm run build"

# --- 6. Contrôles -------------------------------------------------------------
etape "6/6 Contrôles"
if [[ "$DRY_RUN" -eq 1 ]]; then
  info "dry-run terminé : rien n'a été modifié."
  exit 0
fi

# Mêmes règles que le démarrage (lib/security/startup-checks.ts). Noms seulement.
sudo -u "$CLEVONES_USER" -H -- bash -c "cd '${APP_DIR}' && node --env-file=.env --import tsx -e \"import('./lib/security/startup-checks.ts').then((mod) => { const m = mod.findWeakSecrets ? mod : mod.default; const w = m.findWeakSecrets(); if (w.length) { console.error('SECRETS_FAIBLES ' + w.join(', ')); process.exit(1); } console.log('    OK   startup-checks : aucun secret faible'); })\"" \
  || echec "les contrôles de démarrage refusent ces secrets (noms ci-dessus)."

attendre_health() {
  local i code
  for i in $(seq 1 60); do
    code="$(curl -s -o /dev/null -w '%{http_code}' "http://127.0.0.1:${APP_PORT}/health" || true)"
    if [[ "$code" == "200" ]]; then
      ok "http://127.0.0.1:${APP_PORT}/health répond 200 (après ${i} s)"
      return 0
    fi
    sleep 1
  done
  return 1
}

if [[ "$mise_a_jour" -eq 1 ]] || systemctl is-enabled --quiet clevones-web 2>/dev/null; then
  systemctl start clevones-web
  attendre_health || echec "/health ne répond pas 200. Journal : sudo journalctl -u clevones-web -n 50 --no-pager"
else
  if grep -q . <<<"$(ss -Hltn "( sport = :${APP_PORT} )")"; then
    echec "le port ${APP_PORT} est déjà utilisé : un autre processus tourne (sudo ss -ltnp)."
  fi
  # Journal dans un dossier privé de root (mktemp -d, 0700), sans chown : root
  # ouvre le fichier et le processus d'essai hérite du descripteur. Un fichier
  # appartenant à clevones dans /tmp (partagé, sticky) ne peut pas être ouvert
  # par root en écriture quand fs.protected_regular est actif (défaut Ubuntu).
  dossier_essai="$(mktemp -d)"
  journal="${dossier_essai}/essai.log"
  # shellcheck disable=SC2024  # voulu : root écrit le journal temporaire
  sudo -u "$CLEVONES_USER" -H -- bash -c "cd '${APP_DIR}' && exec node node_modules/next/dist/bin/next start --hostname 127.0.0.1 --port ${APP_PORT}" >"$journal" 2>&1 &
  pid_essai=$!
  arreter_essai() {
    kill "$pid_essai" 2>/dev/null || true
    wait "$pid_essai" 2>/dev/null || true
  }
  trap 'arreter_essai; rm -f "$journal"; rmdir "$dossier_essai" 2>/dev/null || true' EXIT
  if ! attendre_health; then
    printf '\nDernières lignes du démarrage :\n' >&2
    tail -n 30 "$journal" >&2
    echec "/health ne répond pas 200 (démarrage d'essai)."
  fi
  if grep -q 'Refusing to start' "$journal"; then
    echec "démarrage refusé par les contrôles de secrets"
  fi
  if grep -q 'E-mail notifications are NOT delivered' "$journal"; then
    info "avertissement attendu : e-mails non envoyés (EMAIL_PROVIDER=console). Les demandes restent dans /admin/contacts."
  fi
  arreter_essai
  ok "démarrage d'essai arrêté (le service systemd prendra le relais, étape 5)"
fi

printf '\nAPPLICATION_OK %s\n' "$sha"
if [[ "$mise_a_jour" -eq 0 ]]; then
  printf 'Étapes suivantes :\n  sudo bash ops/bootstrap/35-first-admin.sh\n  sudo bash ops/bootstrap/40-service.sh\n'
fi
