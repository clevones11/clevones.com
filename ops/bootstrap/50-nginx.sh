#!/usr/bin/env bash
# Étape 6 du guide docs/deploy/NOUVEAU-SERVEUR.md — Nginx, phase 1 (HTTP seul).
# Installe ops/nginx/*, désactive le site par défaut, teste (nginx -t) avant
# chaque rechargement. Ne touche jamais une configuration déjà passée en HTTPS
# par Certbot (sauf --forcer, qui la sauvegarde d'abord) : relançable après
# Certbot, les contrôles passent alors en HTTPS.
set -euo pipefail
umask 022

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=ops/bootstrap/lib/commun.sh
source "${SCRIPT_DIR}/lib/commun.sh"
NGINX_SRC="${SCRIPT_DIR}/../nginx"
SITE_DEST="/etc/nginx/sites-available/clevones.com.conf"
SITE_LIEN="/etc/nginx/sites-enabled/clevones.com.conf"

usage() {
  cat <<'EOF'
Usage : sudo bash ops/bootstrap/50-nginx.sh [--dry-run] [--forcer]

  --dry-run   affiche ce qui serait fait, ne modifie rien
  --forcer    remplace une configuration déjà modifiée par Certbot (HTTPS) par la
              version HTTP du dépôt ; il faudra relancer certbot ensuite (étape 8)
  -h, --help  cette aide
EOF
}

forcer=0
while [[ $# -gt 0 ]]; do
  case "$1" in
    --dry-run) DRY_RUN=1; shift ;;
    --forcer) forcer=1; shift ;;
    -h|--help) usage; exit 0 ;;
    *) usage >&2; echec "option inconnue : $1" ;;
  esac
done

exiger_root "$@"
exiger_ubuntu_2404
exiger_commande nginx "Lancez d'abord : sudo bash ops/bootstrap/10-system.sh"
[[ "$DRY_RUN" -eq 1 ]] && info "MODE DRY-RUN : aucune modification ne sera faite."

recharger_si_valide() {
  if [[ "$DRY_RUN" -eq 1 ]]; then
    info "[dry-run] nginx -t puis systemctl reload nginx"
    return 0
  fi
  nginx -t 2>&1 | sed 's/^/    /' || true
  nginx -t >/dev/null 2>&1 || echec "nginx -t refuse la configuration : rien n'a été rechargé. Les fichiers précédents sont en *.bak-<date>."
  systemctl reload nginx || systemctl restart nginx
  ok "Nginx rechargé"
}

etape "1/4 Fichiers de configuration"
# Relançable après Certbot : un site déjà en HTTPS n'est jamais écrasé.
installer_site_nginx "${NGINX_SRC}/clevones.com.conf" "$SITE_DEST" "$SITE_LIEN" "$forcer"
installer_fichier "${NGINX_SRC}/clevones-limits.conf" /etc/nginx/conf.d/clevones-limits.conf 644
installer_fichier "${NGINX_SRC}/clevones-proxy.conf" /etc/nginx/snippets/clevones-proxy.conf 644

etape "2/4 Activation du site, retrait du site par défaut"
if [[ -L "$SITE_LIEN" ]]; then
  ok "site déjà activé"
else
  lancer ln -s "$SITE_DEST" "$SITE_LIEN"
fi
if [[ -e /etc/nginx/sites-enabled/default ]]; then
  # Le fichier reste dans sites-available ; seul le lien est retiré.
  lancer rm /etc/nginx/sites-enabled/default
fi

etape "3/4 Test et rechargement"
lancer systemctl enable nginx
recharger_si_valide

etape "4/4 Contrôles"
if [[ "$DRY_RUN" -eq 1 ]]; then
  info "dry-run terminé : rien n'a été modifié."
  exit 0
fi
# Avant Certbot : contrôles en HTTP. Après Certbot : en HTTPS, plus la
# redirection HTTP → HTTPS. Toujours sur 127.0.0.1 (--resolve), jamais par le DNS.
if site_nginx_en_https "$SITE_DEST"; then mode_site="https"; else mode_site="http"; fi
info "site servi en ${mode_site^^}"
controles_nginx_locaux "$mode_site"

config_complete="$(nginx -T 2>/dev/null || true)"
grep -q 'proxy_add_x_forwarded_for' <<<"$config_complete" && echec "\$proxy_add_x_forwarded_for est utilisé quelque part : il conserve la valeur du client (runbook § 6.1)"
ok "X-Forwarded-For écrasé, jamais complété"

if [[ "$mode_site" == "https" ]]; then
  printf '\nNGINX_HTTPS_OK\n'
  printf 'HTTPS déjà en place (Certbot), configuration conservée. Contrôle public : bash ops/bootstrap/60-verify.sh\n'
else
  printf '\nNGINX_HTTP_OK\n'
  printf 'Étape suivante : DNS chez Squarespace (guide, étape 7), puis HTTPS (étape 8).\n'
fi
