#!/usr/bin/env bash
# Étape 5 du guide docs/deploy/NOUVEAU-SERVEUR.md — service systemd.
# Installe ops/systemd/clevones-web.service, crée les dossiers en écriture,
# active le service au démarrage et vérifie /health.
set -euo pipefail
umask 022

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=ops/bootstrap/lib/commun.sh
source "${SCRIPT_DIR}/lib/commun.sh"
UNITE_SRC="${SCRIPT_DIR}/../systemd/clevones-web.service"
UNITE_DEST="/etc/systemd/system/clevones-web.service"

usage() {
  cat <<'EOF'
Usage : sudo bash ops/bootstrap/40-service.sh [--dry-run]

  --dry-run   affiche ce qui serait fait, ne modifie rien
  -h, --help  cette aide
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --dry-run) DRY_RUN=1; shift ;;
    -h|--help) usage; exit 0 ;;
    *) usage >&2; echec "option inconnue : $1" ;;
  esac
done

exiger_root "$@"
exiger_ubuntu_2404
[[ -f "${APP_DIR}/.next/BUILD_ID" ]] || echec "application non construite. Lancez d'abord : sudo bash ops/bootstrap/30-app.sh --sha <SHA>"
[[ -x /usr/bin/node ]] || echec "/usr/bin/node absent (Node.js NodeSource attendu, étape 2)"
[[ "$DRY_RUN" -eq 1 ]] && info "MODE DRY-RUN : aucune modification ne sera faite."

etape "1/4 Dossiers en écriture (.data, .next/cache)"
for d in "${APP_DIR}/.data" "${APP_DIR}/.data/private-documents" "${APP_DIR}/.data/payment-proofs" "${APP_DIR}/.next/cache"; do
  lancer install -d -m 700 -o "$CLEVONES_USER" -g "$CLEVONES_USER" "$d"
done
lancer chmod 600 "$APP_ENV"

etape "2/4 Unité systemd"
installer_fichier "$UNITE_SRC" "$UNITE_DEST" 644
if [[ "$DRY_RUN" -eq 0 ]]; then
  systemd-analyze verify "$UNITE_DEST" || echec "unité invalide (systemd-analyze verify)"
fi
lancer systemctl daemon-reload

etape "3/4 Activation au démarrage et (re)lancement"
lancer systemctl enable clevones-web
lancer systemctl restart clevones-web

etape "4/4 Contrôles"
if [[ "$DRY_RUN" -eq 1 ]]; then
  info "dry-run terminé : rien n'a été modifié."
  exit 0
fi
code=""
for i in $(seq 1 60); do
  code="$(curl -s -o /dev/null -w '%{http_code}' "http://127.0.0.1:${APP_PORT}/health" || true)"
  [[ "$code" == "200" ]] && break
  sleep 1
done
[[ "$code" == "200" ]] || echec "/health ne répond pas 200 (dernier code : ${code:-aucun}). Journal : sudo journalctl -u clevones-web -n 50 --no-pager"
ok "/health répond 200 (après ${i} s)"

[[ "$(systemctl is-enabled clevones-web)" == "enabled" ]] || echec "le service n'est pas activé au démarrage"
ok "service actif ($(systemctl is-active clevones-web)) et activé au démarrage"

utilisateur="$(ps -o user= -p "$(systemctl show -p MainPID --value clevones-web)" | tr -d ' ')"
[[ "$utilisateur" == "$CLEVONES_USER" ]] || echec "le processus tourne sous « ${utilisateur} » au lieu de ${CLEVONES_USER}"
ok "processus exécuté par ${utilisateur} (pas root)"

ecoute="$(ss -Hltn "( sport = :${APP_PORT} )" | awk '{print $4}' | sort -u | tr '\n' ' ')"
for adresse in $ecoute; do
  case "$adresse" in
    127.0.0.1:"${APP_PORT}") ;;
    *) echec "Next.js écoute sur ${adresse} : seul 127.0.0.1 est accepté" ;;
  esac
done
ok "Next.js n'écoute que sur 127.0.0.1:${APP_PORT}"
info "Exposition systemd : $(systemd-analyze security clevones-web 2>/dev/null | tail -1)"

printf '\nSERVICE_OK\n'
printf 'Contrôle du redémarrage : sudo reboot, reconnectez-vous, puis : curl -s http://127.0.0.1:%s/health\n' "$APP_PORT"
printf 'Étape suivante : sudo bash ops/bootstrap/50-nginx.sh\n'
