#!/usr/bin/env bash
# Étape 4 (fin) du guide docs/deploy/NOUVEAU-SERVEUR.md — premier administrateur.
# Lance scripts/create-admin.ts de façon interactive : le mot de passe est
# saisi au clavier sans écho (mode brut du terminal). Il n'apparaît ni à
# l'écran, ni dans l'historique du shell, ni en argument de commande.
# L'autorisation ALLOW_ADMIN_CREATE_IN_PRODUCTION n'existe que le temps de
# cette commande ; elle n'est jamais écrite dans .env.
set -euo pipefail
umask 077

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=ops/bootstrap/lib/commun.sh
source "${SCRIPT_DIR}/lib/commun.sh"

usage() {
  cat <<'EOF'
Usage : sudo bash ops/bootstrap/35-first-admin.sh [--dry-run] [--encore]

  --encore    crée un compte SUPER_ADMIN supplémentaire alors qu'il en existe déjà un
  --dry-run   affiche ce qui serait fait, ne modifie rien
  -h, --help  cette aide

Le script pose quatre questions : e-mail, prénom, nom, puis le mot de passe
(deux fois, rien ne s'affiche pendant la frappe : c'est normal).
EOF
}

encore=0
while [[ $# -gt 0 ]]; do
  case "$1" in
    --encore) encore=1; shift ;;
    --dry-run) DRY_RUN=1; shift ;;
    -h|--help) usage; exit 0 ;;
    *) usage >&2; echec "option inconnue : $1" ;;
  esac
done

exiger_root "$@"
[[ -d "${APP_DIR}/node_modules" ]] || echec "application non installée. Lancez d'abord : sudo bash ops/bootstrap/30-app.sh --sha <SHA>"
[[ -t 0 && -t 1 ]] || echec "ce script doit être lancé dans un terminal interactif (pas dans un tube ni une tâche planifiée)."
[[ -z "$(env_lire "$APP_ENV" ALLOW_ADMIN_CREATE_IN_PRODUCTION)" ]] \
  || echec "ALLOW_ADMIN_CREATE_IN_PRODUCTION est présent dans .env : retirez-le (il ne doit jamais y rester) puis relancez."

etape "1/2 Comptes SUPER_ADMIN existants"
nb="$(sudo -u postgres psql -X -Atq -d "$DB_NAME" -c "SELECT count(*) FROM \"User\" WHERE role = 'SUPER_ADMIN';" 2>/dev/null || echo "?")"
case "$nb" in
  0) ok "aucun pour l'instant" ;;
  "?") echec "table \"User\" illisible : les migrations ont-elles été appliquées (30-app.sh) ?" ;;
  *)
    if [[ "$encore" -eq 0 ]]; then
      ok "${nb} compte(s) SUPER_ADMIN déjà présent(s) : rien à faire (--encore pour en ajouter un)"
      exit 0
    fi
    info "${nb} compte(s) existant(s), ajout demandé (--encore)"
    ;;
esac

etape "2/2 Création interactive"
info "Choisissez une phrase secrète longue (au moins 4 mots) et rangez-la dans un gestionnaire de mots de passe."
if [[ "$DRY_RUN" -eq 1 ]]; then
  info "[dry-run] sudo -u ${CLEVONES_USER} env ALLOW_ADMIN_CREATE_IN_PRODUCTION=true npm run admin:create"
  exit 0
fi
sudo -u "$CLEVONES_USER" -H -- env ALLOW_ADMIN_CREATE_IN_PRODUCTION=true bash -c "cd '${APP_DIR}' && npm run --silent admin:create"

printf '\nPREMIER_ADMIN_OK\n'
printf 'La double authentification (MFA) sera exigée à la première connexion, une fois HTTPS en place (étape 9).\n'
printf 'Étape suivante : sudo bash ops/bootstrap/40-service.sh\n'
