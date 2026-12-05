#!/usr/bin/env bash
# Étape 6 du guide docs/deploy/NOUVEAU-SERVEUR.md — Nginx, phase 1 (HTTP seul).
# Installe ops/nginx/*, désactive le site par défaut, teste (nginx -t) avant
# chaque rechargement. Ne touche jamais une configuration déjà passée en HTTPS
# par Certbot (sauf --forcer, qui la sauvegarde d'abord).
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
if [[ -f "$SITE_DEST" ]] && grep -q 'managed by Certbot' "$SITE_DEST"; then
  if [[ "$forcer" -eq 0 ]]; then
    ok "${SITE_DEST} est déjà en HTTPS (Certbot) : laissé tel quel. --forcer pour le remplacer."
  else
    avert "remplacement de la configuration HTTPS par la version HTTP (sauvegarde *.bak-<date>)"
    installer_fichier "${NGINX_SRC}/clevones.com.conf" "$SITE_DEST" 644
  fi
else
  installer_fichier "${NGINX_SRC}/clevones.com.conf" "$SITE_DEST" 644
fi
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
code="$(curl -s -o /dev/null -w '%{http_code}' -H 'Host: clevones.com' http://127.0.0.1/health || true)"
[[ "$code" == "200" ]] || echec "http://clevones.com/health (via Nginx local) répond ${code:-rien} au lieu de 200. Le service tourne-t-il ? sudo systemctl status clevones-web"
ok "Nginx → Next.js : /health 200"

cible="$(curl -s -o /dev/null -w '%{http_code} %{redirect_url}' -H 'Host: www.clevones.com' http://127.0.0.1/a-propos?x=1 || true)"
[[ "$cible" == "301 http"*"://clevones.com/a-propos?x=1" ]] || echec "www.clevones.com ne redirige pas vers le domaine nu (obtenu : ${cible})"
ok "www → domaine nu : ${cible}"

code="$(curl -s -o /dev/null -w '%{http_code}' -H 'Host: inconnu.example' http://127.0.0.1/ || true)"
[[ "$code" == "000" ]] || echec "un hôte inconnu reçoit ${code} au lieu d'une connexion fermée (444)"
ok "hôte inconnu : connexion fermée"

serveur="$(curl -sI -H 'Host: clevones.com' http://127.0.0.1/health | awk -F': ' 'tolower($1)=="server" {print $2}' | tr -d '\r')"
[[ "$serveur" == "nginx" ]] || echec "en-tête Server inattendu « ${serveur} » (server_tokens off attendu)"
ok "en-tête Server sans version"

config_complete="$(nginx -T 2>/dev/null || true)"
grep -q 'proxy_add_x_forwarded_for' <<<"$config_complete" && echec "\$proxy_add_x_forwarded_for est utilisé quelque part : il conserve la valeur du client (runbook § 6.1)"
ok "X-Forwarded-For écrasé, jamais complété"

printf '\nNGINX_HTTP_OK\n'
printf 'Étape suivante : DNS chez Squarespace (guide, étape 7), puis HTTPS (étape 8).\n'
