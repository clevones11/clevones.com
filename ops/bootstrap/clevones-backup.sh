#!/usr/bin/env bash
# Sauvegarde complète de clevones.com — guide docs/deploy/NOUVEAU-SERVEUR.md, étape 10.
# Installé par 70-backups.sh dans /usr/local/lib/clevones/ (copie root) et lancé
# chaque jour par clevones-backup.timer.
#
#   1. dump PostgreSQL (scripts/backup-postgres.sh) + vérification (verify-backup.sh)
#   2. archive de .data/ (documents privés, preuves de paiement)
#   3. chiffrement GPG avec la clé PUBLIQUE de sauvegarde (la clé privée reste
#      hors de la VM, chez le propriétaire)
#   4. envoi vers le bucket Cloud Storage avec le compte de service de la VM
#      (droit de création d'objets seulement)
#   5. rotation locale : les 14 sauvegardes les plus récentes sont gardées sur la VM
#
# Ne lit jamais .env. N'affiche aucun secret (le jeton d'accès Google reste
# dans un fichier 600 temporaire, jamais en argument de commande).
set -euo pipefail
umask 077

LIB_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
CONFIG="/etc/clevones/backup.conf"
BACKUP_ROOT="/var/backups/clevones.com"
APP_DIR="/home/clevones/apps/clevones.com"
DB_NAME="clevones_prod"
PREFIXE_OBJET="clevones.com"
GARDER_LOCAL=14

usage() {
  cat <<'EOF'
Usage : sudo /usr/local/lib/clevones/clevones-backup.sh [options]

  --restore-test   restaure aussi le dump dans une base temporaire, puis la supprime
  --sans-envoi     ne copie pas vers Cloud Storage (diagnostic)
  --config FICHIER configuration (défaut : /etc/clevones/backup.conf)
  --dry-run        affiche ce qui serait fait, ne modifie rien
  -h, --help       cette aide
EOF
}

echec() { printf 'ÉCHEC_SAUVEGARDE : %s\n' "$*" >&2; exit 1; }

restore_test=0
envoi=1
dry_run=0
while [[ $# -gt 0 ]]; do
  case "$1" in
    --restore-test) restore_test=1; shift ;;
    --sans-envoi) envoi=0; shift ;;
    --config) CONFIG="${2:?valeur manquante}"; shift 2 ;;
    --dry-run) dry_run=1; shift ;;
    -h|--help) usage; exit 0 ;;
    *) usage >&2; echec "option inconnue : $1" ;;
  esac
done

[[ "${EUID}" -eq 0 ]] || echec "à lancer en root (sudo)"
[[ -r "$CONFIG" ]] || echec "configuration ${CONFIG} absente : lancez ops/bootstrap/70-backups.sh"
BUCKET=""
CLE_PUBLIQUE=""
# shellcheck source=/dev/null
source "$CONFIG"
[[ "$BUCKET" =~ ^[a-z0-9][a-z0-9._-]{1,61}[a-z0-9]$ ]] || echec "BUCKET invalide dans ${CONFIG}"
[[ -s "$CLE_PUBLIQUE" ]] || echec "clé publique de sauvegarde absente (${CLE_PUBLIQUE})"
for s in backup-postgres.sh verify-backup.sh; do
  [[ -f "${LIB_DIR}/${s}" ]] || echec "${LIB_DIR}/${s} absent : relancez ops/bootstrap/70-backups.sh"
done
for c in gpg curl python3 tar sha256sum; do
  command -v "$c" >/dev/null 2>&1 || echec "commande ${c} introuvable"
done

if [[ "$dry_run" -eq 1 ]]; then
  printf '[dry-run] dump %s vers %s/<STAMP>/, vérification%s\n' "$DB_NAME" "$BACKUP_ROOT" "$([[ $restore_test -eq 1 ]] && printf ' + restauration test')"
  printf '[dry-run] archive %s/.data, chiffrement GPG (%s)\n' "$APP_DIR" "$CLE_PUBLIQUE"
  [[ "$envoi" -eq 1 ]] && printf '[dry-run] envoi vers gs://%s/%s/<STAMP>/\n' "$BUCKET" "$PREFIXE_OBJET"
  printf '[dry-run] rotation locale : garder les %s sauvegardes les plus récentes\n' "$GARDER_LOCAL"
  exit 0
fi

travail="$(mktemp -d)"
trap 'rm -rf "$travail"' EXIT

# 1. Base de données ----------------------------------------------------------
sortie="$(bash "${LIB_DIR}/backup-postgres.sh" --backup-root "$BACKUP_ROOT" --dbname "$DB_NAME" --max-disk-pct 90)"
printf '%s\n' "$sortie"
dump="$(awk -F= '/^DUMP=/{print substr($0, index($0,"=")+1); exit}' <<<"$sortie")"
dossier="$(awk -F= '/^BACKUP_DIR=/{print substr($0, index($0,"=")+1); exit}' <<<"$sortie")"
[[ -s "$dump" && -d "$dossier" ]] || echec "le dump n'a pas été produit"
stamp="$(basename "$dossier")"

verif=(--dump "$dump")
if [[ "$restore_test" -eq 1 ]]; then
  verif+=(--restore-test --temp-db "clevones_restore_$(tr '[:upper:]' '[:lower:]' <<<"$stamp")")
fi
bash "${LIB_DIR}/verify-backup.sh" "${verif[@]}"

# 2. Fichiers .data -----------------------------------------------------------
if [[ -d "${APP_DIR}/.data" ]]; then
  tar -C "$APP_DIR" -czf "${dossier}/data.tar.gz" .data
else
  tar -czf "${dossier}/data.tar.gz" -T /dev/null
fi
tar -tzf "${dossier}/data.tar.gz" >/dev/null || echec "archive .data illisible"
printf 'DATA_ARCHIVE_OK octets=%s\n' "$(stat -c %s "${dossier}/data.tar.gz")"

# Empreintes des fichiers en clair, par nom court : vérifiables après
# déchiffrement sur une autre machine (sha256sum -c MANIFEST.sha256).
( cd "$dossier" && sha256sum "$(basename "$dump")" data.tar.gz > MANIFEST.sha256 )

# 3. Chiffrement --------------------------------------------------------------
export GNUPGHOME="${travail}/gnupg"
install -d -m 700 "$GNUPGHOME"
for f in "$dump" "${dossier}/data.tar.gz"; do
  gpg --batch --yes --quiet --trust-model always --recipient-file "$CLE_PUBLIQUE" \
    --output "${f}.gpg" --encrypt "$f"
  [[ -s "${f}.gpg" ]] || echec "chiffrement de $(basename "$f") échoué"
done
printf 'CHIFFREMENT_OK\n'

# 4. Envoi vers Cloud Storage -------------------------------------------------
if [[ "$envoi" -eq 1 ]]; then
  entete="${travail}/entete"
  jeton="$(curl -sf -H 'Metadata-Flavor: Google' \
    'http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token' \
    | python3 -c 'import json,sys; print(json.load(sys.stdin)["access_token"])')" \
    || echec "jeton du compte de service indisponible (VM sans compte de service ?)"
  printf 'Authorization: Bearer %s\n' "$jeton" > "$entete"
  unset jeton
  for f in "${dump}.gpg" "${dossier}/data.tar.gz.gpg" "${dossier}/MANIFEST.sha256"; do
    nom="${PREFIXE_OBJET}%2F${stamp}%2F$(basename "$f")"
    code="$(curl -s -o "${travail}/reponse" -w '%{http_code}' --retry 3 --retry-delay 5 \
      -X POST -H @"$entete" -H 'Content-Type: application/octet-stream' -T "$f" \
      "https://storage.googleapis.com/upload/storage/v1/b/${BUCKET}/o?uploadType=media&name=${nom}")"
    if [[ "$code" != "200" ]]; then
      echec "envoi de $(basename "$f") refusé (HTTP ${code}). 403 : droits du compte de service ou portée « cloud-platform » de la VM (guide, étape 10)."
    fi
    printf 'ENVOI_OK gs://%s/%s/%s/%s\n' "$BUCKET" "$PREFIXE_OBJET" "$stamp" "$(basename "$f")"
  done
  rm -f "$entete"
  # Les copies chiffrées sont dans le bucket ; localement, seul le clair (root, 600) reste.
  rm -f "${dump}.gpg" "${dossier}/data.tar.gz.gpg"
fi

# 5. Rotation locale ----------------------------------------------------------
# Seuls les dossiers horodatés (AAAAMMJJTHHMMSSZ) directement sous la racine
# sont concernés. Le bucket garde, lui, l'historique long (règle de cycle de vie).
mapfile -t stamps < <(find "$BACKUP_ROOT" -mindepth 1 -maxdepth 1 -type d \
  -regextype posix-extended -regex '.*/[0-9]{8}T[0-9]{6}Z' -printf '%f\n' | sort)
if (( ${#stamps[@]} > GARDER_LOCAL )); then
  for ancien in "${stamps[@]:0:${#stamps[@]}-GARDER_LOCAL}"; do
    rm -rf -- "${BACKUP_ROOT:?}/${ancien}"
    printf 'ROTATION_SUPPRIME %s\n' "$ancien"
  done
fi
printf 'ROTATION_OK gardées=%s\n' "$(( ${#stamps[@]} < GARDER_LOCAL ? ${#stamps[@]} : GARDER_LOCAL ))"

date -u +%Y-%m-%dT%H:%M:%SZ > "${BACKUP_ROOT}/DERNIERE_SAUVEGARDE_OK"
printf 'SAUVEGARDE_COMPLETE_OK stamp=%s envoi=%s restore_test=%s\n' "$stamp" "$envoi" "$restore_test"
