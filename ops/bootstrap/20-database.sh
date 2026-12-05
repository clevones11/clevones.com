#!/usr/bin/env bash
# Étape 3 du guide docs/deploy/NOUVEAU-SERVEUR.md — base de données.
# Crée le rôle applicatif (sans superutilisateur) et la base clevones_prod,
# génère le mot de passe sur la VM et écrit DATABASE_URL directement dans
# .env (mode 600, propriétaire clevones). Le mot de passe n'est jamais affiché
# et ne passe jamais en argument de commande.
set -euo pipefail
umask 077

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=ops/bootstrap/lib/commun.sh
source "${SCRIPT_DIR}/lib/commun.sh"

usage() {
  cat <<'EOF'
Usage : sudo bash ops/bootstrap/20-database.sh [--dry-run] [--nouveau-mot-de-passe]

  --dry-run               affiche ce qui serait fait, ne modifie rien
  --nouveau-mot-de-passe  force un nouveau mot de passe même si celui de .env
                          fonctionne (rotation ; redémarrez ensuite l'application)
  -h, --help              cette aide
EOF
}

rotation=0
while [[ $# -gt 0 ]]; do
  case "$1" in
    --dry-run) DRY_RUN=1; shift ;;
    --nouveau-mot-de-passe) rotation=1; shift ;;
    -h|--help) usage; exit 0 ;;
    *) usage >&2; echec "option inconnue : $1" ;;
  esac
done

exiger_root "$@"
exiger_ubuntu_2404
exiger_commande psql "Lancez d'abord : sudo bash ops/bootstrap/10-system.sh"
exiger_commande openssl "Lancez d'abord : sudo bash ops/bootstrap/10-system.sh"
id "$CLEVONES_USER" >/dev/null 2>&1 || echec "utilisateur ${CLEVONES_USER} absent. Lancez d'abord : sudo bash ops/bootstrap/10-system.sh"
[[ "$DRY_RUN" -eq 1 ]] && info "MODE DRY-RUN : aucune modification ne sera faite."

psql_admin() {
  sudo -u postgres psql -X -v ON_ERROR_STOP=1 -Atq -d postgres "$@"
}

# Teste une connexion TCP locale avec le rôle applicatif. Mot de passe par
# variable d'environnement du seul processus psql, jamais en argument.
connexion_app_ok() {
  local mdp="$1"
  PGPASSWORD="$mdp" PGCONNECT_TIMEOUT=5 psql -X -w -h 127.0.0.1 -p 5432 -U "$DB_ROLE" -d "$DB_NAME" -Atqc 'SELECT 1;' >/dev/null 2>&1
}

etape "1/4 PostgreSQL disponible"
systemctl is-active --quiet postgresql || echec "PostgreSQL n'est pas actif. Vérifiez : sudo systemctl status postgresql"
ok "PostgreSQL $(psql_admin -c 'SHOW server_version;')"

etape "2/4 Dossier de l'application et fichier .env"
lancer install -d -m 750 -o "$CLEVONES_USER" -g "$CLEVONES_USER" "${CLEVONES_HOME}/apps"
lancer install -d -m 750 -o "$CLEVONES_USER" -g "$CLEVONES_USER" "$APP_DIR"
if [[ -f "$APP_ENV" ]]; then
  ok "${APP_ENV} existe déjà (conservé)"
else
  lancer install -m 600 -o "$CLEVONES_USER" -g "$CLEVONES_USER" /dev/null "$APP_ENV"
fi
if [[ "$DRY_RUN" -eq 0 ]]; then
  chown "${CLEVONES_USER}:${CLEVONES_USER}" "$APP_ENV"
  chmod 600 "$APP_ENV"
fi

etape "3/4 Rôle « ${DB_ROLE} » et base « ${DB_NAME} »"
role_existe="$(psql_admin -c "SELECT 1 FROM pg_roles WHERE rolname = '${DB_ROLE}';")"
base_existe="$(psql_admin -c "SELECT 1 FROM pg_database WHERE datname = '${DB_NAME}';")"

url_actuelle="$(env_lire "$APP_ENV" DATABASE_URL)"
mdp_actuel=""
if [[ -n "$url_actuelle" ]] && database_url_valide "$url_actuelle"; then
  [[ "$url_actuelle" =~ ^postgres(ql)?://[^:/@]+:([^@]+)@ ]] && mdp_actuel="${BASH_REMATCH[2]}"
fi

if [[ "$role_existe" != "1" ]]; then
  # Rôle créé sans mot de passe ; le mot de passe est posé juste après.
  lancer psql_admin -c "CREATE ROLE ${DB_ROLE} LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;"
else
  ok "rôle ${DB_ROLE} déjà présent"
  lancer psql_admin -c "ALTER ROLE ${DB_ROLE} LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;"
fi
if [[ "$base_existe" != "1" ]]; then
  lancer psql_admin -c "CREATE DATABASE ${DB_NAME} OWNER ${DB_ROLE} ENCODING 'UTF8' TEMPLATE template0;"
else
  ok "base ${DB_NAME} déjà présente (jamais supprimée ni recréée par ce script)"
fi
lancer psql_admin -c "REVOKE ALL ON DATABASE ${DB_NAME} FROM PUBLIC;"
lancer psql_admin -c "GRANT CONNECT, TEMPORARY ON DATABASE ${DB_NAME} TO ${DB_ROLE};"

besoin_mdp=1
if [[ "$rotation" -eq 0 && -n "$mdp_actuel" && "$DRY_RUN" -eq 0 ]] && connexion_app_ok "$mdp_actuel"; then
  besoin_mdp=0
  ok "DATABASE_URL de .env fonctionne déjà : mot de passe conservé"
fi

if [[ "$besoin_mdp" -eq 1 ]]; then
  if [[ "$DRY_RUN" -eq 1 ]]; then
    info "[dry-run] générer un mot de passe (openssl rand -hex 32), le poser sur ${DB_ROLE} et écrire DATABASE_URL dans .env"
  else
    mdp="$(openssl rand -hex 32)"
    # Le mot de passe passe par un tube (printf est interne au shell : pas de
    # processus visible dans « ps »). La journalisation de l'instruction est
    # coupée pour cette session, même en cas d'erreur.
    printf "SET log_statement = 'none';\nSET log_min_error_statement = 'panic';\nALTER ROLE %s WITH PASSWORD '%s';\n" "$DB_ROLE" "$mdp" \
      | sudo -u postgres psql -X -v ON_ERROR_STOP=1 -q -d postgres >/dev/null
    CLEVONES_VALEUR="${DB_URL_SCHEME}://${DB_ROLE}:${mdp}@127.0.0.1:5432/${DB_NAME}?schema=public" env_ecrire "$APP_ENV" DATABASE_URL
    connexion_app_ok "$mdp" || echec "la connexion avec le nouveau mot de passe échoue. Vérifiez pg_hba.conf (lignes host … 127.0.0.1/32 scram-sha-256)."
    ok "mot de passe généré (${#mdp} caractères, non affiché) et DATABASE_URL écrit dans ${APP_ENV}"
    unset mdp
    if [[ "$rotation" -eq 1 ]] && systemctl is-active --quiet clevones-web 2>/dev/null; then
      avert "rotation faite : redémarrez l'application → sudo systemctl restart clevones-web"
    fi
  fi
fi
unset mdp_actuel url_actuelle

etape "4/4 Contrôles"
if [[ "$DRY_RUN" -eq 1 ]]; then
  info "dry-run terminé : rien n'a été modifié."
  exit 0
fi
droits="$(psql_admin -c "SELECT rolsuper::text || ' ' || rolcreaterole::text || ' ' || rolcreatedb::text FROM pg_roles WHERE rolname = '${DB_ROLE}';")"
[[ "$droits" == "false false false" ]] || echec "le rôle ${DB_ROLE} a des droits trop larges (superuser/createrole/createdb = ${droits})"
ok "rôle ${DB_ROLE} : ni superutilisateur, ni createrole, ni createdb"

proprio="$(psql_admin -c "SELECT pg_get_userbyid(datdba) FROM pg_database WHERE datname = '${DB_NAME}';")"
[[ "$proprio" == "$DB_ROLE" ]] || echec "la base ${DB_NAME} appartient à ${proprio} au lieu de ${DB_ROLE}"
ok "base ${DB_NAME} propriété de ${DB_ROLE} (nécessaire à prisma migrate deploy)"

url="$(env_lire "$APP_ENV" DATABASE_URL)"
[[ "$url" =~ ^postgres(ql)?://[^:/@]+:([^@]+)@ ]] || echec "DATABASE_URL absent ou illisible dans ${APP_ENV}"
connexion_app_ok "${BASH_REMATCH[2]}" || echec "connexion refusée avec le rôle applicatif"
unset url
ok "connexion réussie avec le rôle applicatif (127.0.0.1)"

mode="$(stat -c '%a %U:%G' "$APP_ENV")"
[[ "$mode" == "600 ${CLEVONES_USER}:${CLEVONES_USER}" ]] || echec ".env a les droits « ${mode} » au lieu de « 600 ${CLEVONES_USER}:${CLEVONES_USER} »"
ok ".env : ${mode}"

ip_interne="$(hostname -I | awk '{print $1}')"
if [[ -n "$ip_interne" ]]; then
  if pg_isready -q -h "$ip_interne" -p 5432 -t 3; then
    echec "PostgreSQL répond sur l'adresse réseau ${ip_interne} : il doit refuser tout accès distant (listen_addresses = 'localhost')"
  fi
  ok "accès réseau refusé sur ${ip_interne}:5432 (attendu)"
fi

printf '\nBASE_DE_DONNEES_OK\n'
printf 'Étape suivante : sudo bash ops/bootstrap/30-app.sh --sha <SHA de 40 caractères>\n'
