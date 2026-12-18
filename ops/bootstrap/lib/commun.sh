# shellcheck shell=bash disable=SC2034
# (SC2034 : les constantes servent aux scripts qui chargent ce fichier.)
# Fonctions et constantes communes aux scripts ops/bootstrap/*.sh.
# Ce fichier est chargé par « source », il ne s'exécute pas seul.
#
# Règles : aucun secret n'est passé en argument de commande (visible dans
# « ps »), aucun secret n'est affiché. Les valeurs secrètes circulent par
# variables d'environnement d'un seul processus, par tube ou par fichier 600.

# Chemins et noms fixés pour les guides docs/deploy/NOUVEAU-SERVEUR.md (GCP)
# et docs/deploy/NOUVEAU-SERVEUR-AWS.md (AWS).
readonly CLEVONES_USER="clevones"
readonly CLEVONES_HOME="/home/clevones"
readonly APP_DIR="/home/clevones/apps/clevones.com"
readonly APP_ENV="${APP_DIR}/.env"
readonly APP_PORT="3000"
readonly APP_ORIGIN_PROD="https://clevones.com"
readonly REPO_URL="https://github.com/clevones11/clevones.com.git"
readonly DB_NAME="clevones_prod"
readonly DB_ROLE="clevones_app"
# Préfixe des URL de connexion : les URL sont construites à partir de variables,
# aucune URL avec identifiants n'est écrite en clair dans le dépôt.
readonly DB_URL_SCHEME="postgresql"
readonly PG_MAJOR_DEFAUT="18"
readonly NODE_MAJOR_DEFAUT="22"
readonly BACKUP_ROOT="/var/backups/clevones.com"
readonly CONF_DIR="/etc/clevones"

DRY_RUN=0

# Fournisseur d'hébergement : « gcp » (défaut, guide NOUVEAU-SERVEUR.md) ou
# « aws » (guide NOUVEAU-SERVEUR-AWS.md). Choisi par --cloud=… ou par la
# variable CLOUD_PROVIDER (avec sudo : sudo CLOUD_PROVIDER=aws bash …).
CLOUD="${CLOUD_PROVIDER:-gcp}"

valider_cloud() {
  case "$CLOUD" in
    gcp|aws) ;;
    *) echec "fournisseur inconnu : « ${CLOUD} » (attendu : --cloud=gcp ou --cloud=aws)" ;;
  esac
}

etape() { printf '\n==> %s\n' "$*"; }
info() { printf '    %s\n' "$*"; }
ok() { printf '    OK   %s\n' "$*"; }
avert() { printf '    ATTENTION  %s\n' "$*" >&2; }
echec() {
  printf '\nÉCHEC : %s\n' "$*" >&2
  printf "Rien de plus n'a été fait. Corrigez puis relancez le même script : il reprend sans casse.\n" >&2
  exit 1
}

# Exécute une commande, ou l'affiche seulement avec --dry-run.
# Ne jamais passer de secret en argument à cette fonction.
lancer() {
  if [[ "$DRY_RUN" -eq 1 ]]; then
    printf '    [dry-run] %s\n' "$*"
    return 0
  fi
  "$@"
}

exiger_root() {
  if [[ "${EUID}" -ne 0 ]]; then
    echec "ce script doit être lancé avec sudo : sudo bash $0 $*"
  fi
}

exiger_ubuntu_2404() {
  local id="" version=""
  if [[ -r /etc/os-release ]]; then
    # shellcheck disable=SC1091
    id="$(. /etc/os-release && printf '%s' "${ID:-}")"
    # shellcheck disable=SC1091
    version="$(. /etc/os-release && printf '%s' "${VERSION_ID:-}")"
  fi
  if [[ "$id" != "ubuntu" || "$version" != "24.04" ]]; then
    echec "système attendu : Ubuntu 24.04 LTS (trouvé : ${id:-inconnu} ${version:-?}). Recréez la VM avec la bonne image (étape 1)."
  fi
}

exiger_commande() {
  local cmd="$1" conseil="$2"
  command -v "$cmd" >/dev/null 2>&1 || echec "commande « ${cmd} » introuvable. ${conseil}"
}

# Installe SRC vers DEST avec MODE si le contenu diffère. Sauvegarde l'ancien.
installer_fichier() {
  local src="$1" dest="$2" mode="$3"
  [[ -f "$src" ]] || echec "fichier source absent : ${src}"
  if [[ -f "$dest" ]] && cmp -s "$src" "$dest"; then
    ok "${dest} déjà à jour"
    return 0
  fi
  if [[ "$DRY_RUN" -eq 1 ]]; then
    printf '    [dry-run] installer %s -> %s (mode %s)\n' "$src" "$dest" "$mode"
    return 0
  fi
  if [[ -f "$dest" ]]; then
    cp -a "$dest" "${dest}.bak-$(date -u +%Y%m%dT%H%M%SZ)"
  fi
  install -D -m "$mode" "$src" "$dest"
  ok "${dest} installé"
}

# Écrit l'entrée standard dans DEST (mode MODE) si le contenu diffère.
ecrire_fichier() {
  local dest="$1" mode="$2" tmp
  tmp="$(mktemp)"
  cat > "$tmp"
  if [[ -f "$dest" ]] && cmp -s "$tmp" "$dest"; then
    rm -f "$tmp"
    ok "${dest} déjà à jour"
    return 0
  fi
  if [[ "$DRY_RUN" -eq 1 ]]; then
    printf '    [dry-run] écrire %s (mode %s) :\n' "$dest" "$mode"
    sed 's/^/        | /' "$tmp"
    rm -f "$tmp"
    return 0
  fi
  if [[ -f "$dest" ]]; then
    cp -a "$dest" "${dest}.bak-$(date -u +%Y%m%dT%H%M%SZ)"
  fi
  install -D -m "$mode" "$tmp" "$dest"
  rm -f "$tmp"
  ok "${dest} écrit"
}

# Nombre de connexions SSH établies vers ce serveur.
sessions_ssh_ouvertes() {
  ss -Htn state established '( sport = :22 )' 2>/dev/null | wc -l
}

# Avant de toucher à SSH ou au pare-feu : une seconde session doit être ouverte.
exiger_seconde_session() {
  local confirme="$1" n
  n="$(sessions_ssh_ouvertes)"
  if [[ "$n" -ge 2 ]]; then
    ok "${n} sessions SSH ouvertes (une de secours au moins)"
    return 0
  fi
  if [[ "$confirme" -eq 1 ]]; then
    avert "une seule session SSH détectée, poursuite sur confirmation (--confirme-seconde-session)"
    return 0
  fi
  if [[ "$DRY_RUN" -eq 1 ]]; then
    avert "une seule session SSH détectée : en exécution réelle, le script s'arrêterait ici"
    return 0
  fi
  echec "ouvrez d'abord une SECONDE session SSH vers ce serveur et laissez-la ouverte (guide, étape 2). Elle sert de secours si SSH ou le pare-feu se ferment par erreur."
}

# Vérifie la configuration sshd puis la fait prendre en compte.
# Ubuntu 24.04 active ssh par socket : tant qu'aucune connexion SSH n'est
# arrivée (accès par Session Manager, par exemple), ssh.service est inactif et
# le dossier de séparation de privilèges /run/sshd n'existe pas. « sshd -t »
# échoue alors avec « Missing privilege separation directory: /run/sshd ».
# On crée donc ce dossier avant de tester (mêmes droits que ssh.service), et
# on ne recharge ssh.service que s'il tourne : sinon, sshd lira la nouvelle
# configuration à son prochain démarrage.
# Argument facultatif : dossier de séparation de privilèges (tests).
appliquer_config_ssh() {
  local privsep="${1:-/run/sshd}" sortie
  install -d -m 0755 "$privsep"
  if ! sortie="$(sshd -t 2>&1)"; then
    printf '%s\n' "${sortie:-(aucun message)}" | sed 's/^/    sshd -t : /' >&2
    echec "sshd -t refuse la configuration SSH (message ci-dessus). Rien n'a été rechargé : le service ssh et les sessions ouvertes sont inchangés. La cause peut venir du fichier de durcissement /etc/ssh/sshd_config.d/10-clevones-hardening.conf, d'un autre fichier de /etc/ssh/sshd_config ou /etc/ssh/sshd_config.d/, ou du système (dossier, clé d'hôte, droits). Corrigez ce que sshd signale, puis relancez."
  fi
  ok "sshd -t : configuration SSH valide"
  if systemctl is-active --quiet ssh.service; then
    systemctl reload ssh.service \
      || echec "le rechargement de ssh.service a échoué. Les sessions ouvertes restent actives. Consultez : sudo systemctl status ssh.service ; sudo journalctl -u ssh.service -n 50"
    ok "ssh.service rechargé"
  elif systemctl is-active --quiet ssh.socket; then
    ok "ssh.service inactif, ssh.socket actif (activation par socket) : sshd lira la nouvelle configuration à la prochaine connexion SSH"
  else
    avert "ni ssh.service ni ssh.socket ne sont actifs : sshd lira la nouvelle configuration à son prochain démarrage."
  fi
}

# --- Fichier .env (jamais affiché) -----------------------------------------

# Affiche sur la sortie standard la valeur d'une clé (ligne non commentée),
# sans guillemets. À capturer dans une variable, jamais à afficher.
env_lire() {
  local fichier="$1" cle="$2"
  [[ -f "$fichier" ]] || return 0
  CLE="$cle" awk '
    BEGIN { k = ENVIRON["CLE"]; v = "" }
    $0 ~ "^[[:space:]]*(export[[:space:]]+)?" k "=" {
      line = $0
      sub("^[[:space:]]*(export[[:space:]]+)?" k "=", "", line)
      v = line
    }
    END {
      if (v ~ /^".*"$/ || v ~ /^\047.*\047$/) { v = substr(v, 2, length(v) - 2) }
      if (v != "") { print v }
    }' "$fichier"
}

# Écrit CLE="<valeur>" dans le fichier. La valeur est lue dans la variable
# CLEVONES_VALEUR (jamais en argument). Remplace la première ligne active de la
# clé, supprime les doublons, ajoute la ligne si elle est absente.
env_ecrire() {
  local fichier="$1" cle="$2" valeur="${CLEVONES_VALEUR:-}" tmp
  if [[ "$valeur" == *'"'* || "$valeur" == *$'\n'* ]]; then
    echec "valeur invalide pour ${cle} (guillemet ou retour à la ligne)"
  fi
  if [[ "$DRY_RUN" -eq 1 ]]; then
    printf '    [dry-run] écrire %s dans %s (valeur non affichée, %s caractères)\n' "$cle" "$fichier" "${#valeur}"
    return 0
  fi
  tmp="$(mktemp "${fichier}.XXXXXX")"
  CLE="$cle" CLEVONES_VALEUR="$valeur" awk '
    BEGIN { k = ENVIRON["CLE"]; v = ENVIRON["CLEVONES_VALEUR"]; fait = 0 }
    $0 ~ "^[[:space:]]*(export[[:space:]]+)?" k "=" {
      if (!fait) { print k "=\"" v "\""; fait = 1 }
      next
    }
    { print }
    END { if (!fait) { print k "=\"" v "\"" } }' "$fichier" > "$tmp"
  proprietaire_env "$tmp"
  mv -f "$tmp" "$fichier"
}

# Droits du fichier .env : 600, propriétaire clevones (si lancé en root).
proprietaire_env() {
  if [[ "${EUID}" -eq 0 ]]; then
    chown "${CLEVONES_USER}:${CLEVONES_USER}" "$1"
  fi
  chmod 600 "$1"
}

# Supprime toute ligne active de la clé (les commentaires restent).
env_supprimer() {
  local fichier="$1" cle="$2" tmp
  [[ -f "$fichier" ]] || return 0
  if [[ -z "$(env_lire "$fichier" "$cle")" ]] && ! grep -Eq "^[[:space:]]*(export[[:space:]]+)?${cle}=" "$fichier"; then
    return 0
  fi
  if [[ "$DRY_RUN" -eq 1 ]]; then
    printf '    [dry-run] supprimer %s de %s\n' "$cle" "$fichier"
    return 0
  fi
  tmp="$(mktemp "${fichier}.XXXXXX")"
  grep -Ev "^[[:space:]]*(export[[:space:]]+)?${cle}=" "$fichier" > "$tmp" || true
  proprietaire_env "$tmp"
  mv -f "$tmp" "$fichier"
}

# --- Contrôle des secrets (mêmes règles que lib/security/startup-checks.ts) --

# Nombre d'octets distincts d'une chaîne lue sur l'entrée standard.
octets_distincts() {
  od -An -v -tx1 | tr -s ' \n' '\n' | sed '/^$/d' | sort -u | wc -l
}

auth_secret_valide() {
  local s="$1" distincts
  [[ "${#s}" -ge 32 ]] || return 1
  distincts="$(printf '%s' "$s" | octets_distincts)"
  [[ "$distincts" -ge 10 ]] || return 1
  local motif='^ci-only|not-for-production|change-?me|^(secret|password|test|example)'
  shopt -s nocasematch
  if [[ "$s" =~ $motif ]]; then
    shopt -u nocasematch
    return 1
  fi
  shopt -u nocasematch
  return 0
}

mfa_cle_valide() {
  local k="$1" distincts
  [[ "$k" =~ ^[A-Za-z0-9+/]{43}=$ ]] || return 1
  distincts="$(printf '%s' "$k" | base64 -d 2>/dev/null | octets_distincts)"
  [[ "$distincts" -ge 10 ]]
}

database_url_valide() {
  local url="$1"
  [[ "$url" =~ ^postgres(ql)?://[^:/@]+:([^@]+)@ ]] || return 1
  [[ "${BASH_REMATCH[2]}" != "PASSWORD" ]]
}

generer_auth_secret() {
  local s
  while :; do
    s="$(openssl rand -base64 48 | tr -d '\n')"
    if auth_secret_valide "$s"; then
      printf '%s' "$s"
      return 0
    fi
  done
}

generer_mfa_cle() {
  local k
  while :; do
    k="$(openssl rand -base64 32 | tr -d '\n')"
    if mfa_cle_valide "$k"; then
      printf '%s' "$k"
      return 0
    fi
  done
}

# Exécute une commande en tant qu'utilisateur applicatif, dans le dossier de l'application.
en_tant_que_app() {
  lancer sudo -u "$CLEVONES_USER" -H -- bash -c "cd '${APP_DIR}' && export NEXT_TELEMETRY_DISABLED=1 && $*"
}

# --- Nginx (50-nginx.sh) -----------------------------------------------------

# Vrai si le fichier de site Nginx sert déjà HTTPS : marque de Certbot, ou
# directive ssl_certificate / listen … 443 hors commentaire.
site_nginx_en_https() {
  local fichier="$1"
  [[ -f "$fichier" ]] || return 1
  grep -q 'managed by Certbot' "$fichier" && return 0
  grep -Eq '^[[:space:]]*(ssl_certificate[[:space:]]|listen[[:space:]][^;#]*443)' "$fichier"
}

# Installe le site HTTP du dépôt (SRC) vers DEST, sans jamais écraser une
# configuration déjà passée en HTTPS (Certbot l'écrit dans DEST, à travers le
# lien LIEN de sites-enabled), sauf si FORCER vaut 1 (sauvegarde *.bak-<date>).
# Refuse si LIEN est un fichier ordinaire : la configuration active ne serait
# alors pas celle que le script installe.
installer_site_nginx() {
  local src="$1" dest="$2" lien="$3" forcer="$4"
  if [[ -e "$lien" && ! -L "$lien" ]]; then
    echec "${lien} est un fichier ordinaire, pas un lien vers ${dest}. Nginx sert ce fichier, que ce script ne gère pas : comparez-le avec ${dest} (diff), gardez la bonne version dans ${dest}, puis remplacez-le par un lien : sudo ln -sf ${dest} ${lien}"
  fi
  if site_nginx_en_https "$dest"; then
    if [[ "$forcer" -eq 0 ]]; then
      ok "${dest} sert déjà HTTPS (Certbot) : laissé tel quel. --forcer pour le remplacer par la version HTTP du dépôt."
      return 0
    fi
    avert "remplacement de la configuration HTTPS par la version HTTP (sauvegarde *.bak-<date>) : relancez certbot ensuite (étape 8)"
  fi
  installer_fichier "$src" "$dest" 644
}

# Contrôles de l'étape 4/4 de 50-nginx.sh sur le Nginx local, jamais par le DNS
# public : avant la bascule, clevones.com pointe encore vers l'ancien serveur.
# --resolve envoie la requête à 127.0.0.1 en gardant le vrai nom (Host, et en
# HTTPS : SNI et vérification du certificat).
# MODE : « http » (avant Certbot) ou « https » (après Certbot).
controles_nginx_locaux() {
  local mode="$1" domaine="clevones.com" essais="${NGINX_ESSAIS:-10}" base code cible serveur i
  local resolve=(--resolve "${domaine}:80:127.0.0.1" --resolve "www.${domaine}:80:127.0.0.1"
    --resolve "${domaine}:443:127.0.0.1" --resolve "www.${domaine}:443:127.0.0.1")
  case "$mode" in
    http) base="http://${domaine}" ;;
    https) base="https://${domaine}" ;;
    *) echec "controles_nginx_locaux : mode « ${mode} » inconnu (http ou https)" ;;
  esac

  code=""
  for ((i = 1; i <= essais; i++)); do
    code="$(curl -s -o /dev/null -w '%{http_code}' --max-time 10 "${resolve[@]}" "${base}/health" || true)"
    [[ "$code" == "200" ]] && break
    [[ "$i" -lt "$essais" ]] && sleep 1
  done
  if [[ "$code" != "200" ]]; then
    local conseil="Le service tourne-t-il ? sudo systemctl status clevones-web"
    [[ "$mode" == "https" && "$code" == "000" ]] && conseil="000 en HTTPS : certificat refusé ou port 443 fermé. sudo certbot certificates ; sudo nginx -T | grep -n 'listen.*443'"
    echec "${base}/health, servi par le Nginx local (127.0.0.1, sans DNS), répond ${code:-rien} au lieu de 200. ${conseil}"
  fi
  ok "Nginx local → Next.js : ${base}/health 200"

  if [[ "$mode" == "https" ]]; then
    cible="$(curl -s -o /dev/null -w '%{http_code} %{redirect_url}' --max-time 10 "${resolve[@]}" "http://${domaine}/health" || true)"
    [[ "$cible" == "301 https://${domaine}/health" ]] || echec "http://${domaine} ne redirige pas vers HTTPS (obtenu : ${cible})"
    ok "HTTP → HTTPS : ${cible}"
  fi

  cible="$(curl -s -o /dev/null -w '%{http_code} %{redirect_url}' --max-time 10 "${resolve[@]}" "${base/:\/\//://www.}/a-propos?x=1" || true)"
  [[ "$cible" == "301 ${base}/a-propos?x=1" ]] || echec "www.${domaine} ne redirige pas vers le domaine nu (obtenu : ${cible})"
  ok "www → domaine nu : ${cible}"

  code="$(curl -s -o /dev/null -w '%{http_code}' --max-time 10 -H 'Host: inconnu.example' http://127.0.0.1/ || true)"
  [[ "$code" == "000" ]] || echec "un hôte inconnu reçoit ${code} au lieu d'une connexion fermée (444)"
  ok "hôte inconnu : connexion fermée"

  serveur="$(curl -sI --max-time 10 "${resolve[@]}" "${base}/health" | awk -F': ' 'tolower($1)=="server" {print $2}' | tr -d '\r')"
  [[ "$serveur" == "nginx" ]] || echec "en-tête Server inattendu « ${serveur} » (server_tokens off attendu)"
  ok "en-tête Server sans version"
}
