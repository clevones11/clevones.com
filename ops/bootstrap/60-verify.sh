#!/usr/bin/env bash
# Étapes 8 et 9 du guide docs/deploy/NOUVEAU-SERVEUR.md — contrôles publics.
# Lecture seule : n'envoie que des requêtes GET/HEAD vers le site. Peut être
# lancé depuis la VM ou depuis l'ordinateur du propriétaire (curl et openssl).
# Contrôles du runbook docs/security/PRODUCTION-HARDENING.md § 5 et § 13.6.
set -euo pipefail

usage() {
  cat <<'EOF'
Usage : bash ops/bootstrap/60-verify.sh [--domaine clevones.com] [--ip IP_STATIQUE] [--dry-run]

  --domaine NOM  domaine à contrôler (défaut : clevones.com)
  --ip IP        vérifie aussi que le DNS public renvoie bien cette IP
  --dry-run      liste les contrôles sans les exécuter
  -h, --help     cette aide
EOF
}

domaine="clevones.com"
ip_attendue=""
dry_run=0
while [[ $# -gt 0 ]]; do
  case "$1" in
    --domaine) domaine="${2:?valeur manquante}"; shift 2 ;;
    --ip) ip_attendue="${2:?valeur manquante}"; shift 2 ;;
    --dry-run) dry_run=1; shift ;;
    -h|--help) usage; exit 0 ;;
    *) usage >&2; printf 'ÉCHEC : option inconnue : %s\n' "$1" >&2; exit 2 ;;
  esac
done
[[ "$domaine" =~ ^[a-z0-9.-]+$ ]] || { printf 'ÉCHEC : domaine invalide\n' >&2; exit 2; }

for c in curl openssl; do
  command -v "$c" >/dev/null 2>&1 || { printf 'ÉCHEC : commande %s introuvable\n' "$c" >&2; exit 2; }
done

echecs=0
controle() { # libellé, puis commande qui réussit si le contrôle passe
  local libelle="$1"
  shift
  if [[ "$dry_run" -eq 1 ]]; then
    printf '  [dry-run] %s\n' "$libelle"
    return 0
  fi
  if "$@"; then
    printf '  OK      %s\n' "$libelle"
  else
    printf '  ÉCHEC   %s\n' "$libelle"
    echecs=$((echecs + 1))
  fi
}

code_http() { curl -s -o /dev/null -w '%{http_code}' --max-time 15 "$1" || true; }
entetes() { curl -sI --max-time 15 "$1" | tr -d '\r' || true; }

dns_ok() {
  local reponse
  reponse="$(curl -s --max-time 10 "https://dns.google/resolve?name=${domaine}&type=A" || true)"
  [[ "$reponse" == *"\"data\":\"${ip_attendue}\""* ]]
}
sante_ok() { [[ "$(code_http "https://${domaine}/health")" == "200" ]]; }
http_vers_https() {
  local r
  r="$(curl -s -o /dev/null -w '%{http_code} %{redirect_url}' --max-time 15 "http://${domaine}/" || true)"
  [[ "$r" == "301 https://${domaine}/" || "$r" == "308 https://${domaine}/" ]]
}
www_vers_nu() {
  local r
  r="$(curl -s -o /dev/null -w '%{http_code} %{redirect_url}' --max-time 15 "https://www.${domaine}/" || true)"
  [[ "$r" == "301 https://${domaine}/" ]]
}
entete_present() { grep -qi "^$2:" <<<"$(entetes "https://${domaine}$1")"; }
entete_absent() { ! entete_present "$1" "$2"; }
entete_vaut() { grep -qi "^$2: *$3" <<<"$(entetes "https://${domaine}$1")"; }
serveur_sans_version() { grep -qix 'server: nginx' <<<"$(entetes "https://${domaine}/")"; }
certificat_14_jours() {
  echo | openssl s_client -connect "${domaine}:443" -servername "$domaine" 2>/dev/null \
    | openssl x509 -noout -checkend 1209600 >/dev/null 2>&1
}
page_200() { [[ "$(code_http "https://${domaine}$1")" == "200" ]]; }

printf 'Contrôles publics de https://%s\n' "$domaine"
if [[ -n "$ip_attendue" ]]; then
  controle "DNS public (dns.google) : ${domaine} → ${ip_attendue}" dns_ok
fi
controle "/health répond 200 en HTTPS" sante_ok
controle "HTTP redirige vers HTTPS" http_vers_https
controle "www redirige vers le domaine nu" www_vers_nu
controle "certificat valide encore au moins 14 jours" certificat_14_jours
controle "Strict-Transport-Security présent" entete_present / strict-transport-security
controle "Content-Security-Policy présente (bloquante)" entete_present / content-security-policy
controle "Content-Security-Policy-Report-Only ABSENTE" entete_absent / content-security-policy-report-only
controle "X-Content-Type-Options: nosniff" entete_vaut / x-content-type-options nosniff
controle "X-Frame-Options: DENY" entete_vaut / x-frame-options DENY
controle "Referrer-Policy présente" entete_present / referrer-policy
controle "en-tête Server sans numéro de version" serveur_sans_version
controle "/admin/login : Cache-Control no-store" entete_vaut /admin/login cache-control 'no-store'
for page in / /contact /mentions-legales /confidentialite /en /about /privacy /legal-notice; do
  controle "page ${page} répond 200" page_200 "$page"
done

if [[ "$dry_run" -eq 1 ]]; then
  exit 0
fi
if [[ "$echecs" -gt 0 ]]; then
  printf '\nÉCHEC : %s contrôle(s) en échec. Voir « Que faire si… » dans le guide, étapes 8 et 9.\n' "$echecs" >&2
  exit 1
fi
printf '\nCONTROLES_PUBLICS_OK\n'
