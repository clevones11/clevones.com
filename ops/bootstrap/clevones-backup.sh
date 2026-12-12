#!/usr/bin/env bash
# Sauvegarde complète de clevones.com — étape 10 des guides docs/deploy/NOUVEAU-SERVEUR.md
# (GCP) et docs/deploy/NOUVEAU-SERVEUR-AWS.md (AWS).
# Installé par 70-backups.sh dans /usr/local/lib/clevones/ (copie root) et lancé
# chaque jour par clevones-backup.timer.
#
#   1. dump PostgreSQL (scripts/backup-postgres.sh) + vérification (verify-backup.sh)
#   2. archive de .data/ (documents privés, preuves de paiement)
#   3. chiffrement GPG avec la clé PUBLIQUE de sauvegarde (la clé privée reste
#      hors de la VM, chez le propriétaire)
#   4. envoi vers le bucket du fournisseur (FOURNISSEUR dans backup.conf) :
#      - gcp (défaut) : Cloud Storage, compte de service de la VM (création d'objets seulement)
#      - aws : S3, rôle de l'instance lu par IMDSv2 (écriture seule dans le bucket),
#        requête signée par curl --aws-sigv4 : ni AWS CLI, ni clé stockée sur le serveur
#   5. rotation locale : les 14 sauvegardes les plus récentes sont gardées sur la VM
#
# Ne lit jamais .env. N'affiche aucun secret : les jetons et identifiants
# temporaires (Google ou AWS) restent dans des fichiers 600 d'un dossier
# temporaire supprimé à la fin, jamais en argument de commande.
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
  --sans-envoi     ne copie pas vers le bucket (diagnostic)
  --verifier-acces vérifie seulement l'accès au bucket, sans sauvegarde
  --config FICHIER configuration (défaut : /etc/clevones/backup.conf)
  --dry-run        affiche ce qui serait fait, ne modifie rien
  -h, --help       cette aide
EOF
}

echec() { printf 'ÉCHEC_SAUVEGARDE : %s\n' "$*" >&2; exit 1; }

restore_test=0
verifier_acces=0
envoi=1
dry_run=0
while [[ $# -gt 0 ]]; do
  case "$1" in
    --restore-test) restore_test=1; shift ;;
    --sans-envoi) envoi=0; shift ;;
    --verifier-acces) verifier_acces=1; shift ;;
    --config) CONFIG="${2:?valeur manquante}"; shift 2 ;;
    --dry-run) dry_run=1; shift ;;
    -h|--help) usage; exit 0 ;;
    *) usage >&2; echec "option inconnue : $1" ;;
  esac
done

[[ "${EUID}" -eq 0 ]] || echec "à lancer en root (sudo)"
[[ -r "$CONFIG" ]] || echec "configuration ${CONFIG} absente : lancez ops/bootstrap/70-backups.sh"
FOURNISSEUR="gcp"
BUCKET=""
REGION=""
CLE_PUBLIQUE=""
# shellcheck source=/dev/null
source "$CONFIG"
case "$FOURNISSEUR" in
  gcp)
    [[ "$BUCKET" =~ ^[a-z0-9][a-z0-9._-]{1,61}[a-z0-9]$ ]] || echec "BUCKET invalide dans ${CONFIG}"
    schema="gs" ;;
  aws)
    # Pas de point : le certificat TLS de S3 ne couvre pas un nom de bucket pointé.
    [[ "$BUCKET" =~ ^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$ ]] || echec "BUCKET invalide dans ${CONFIG} (S3 : minuscules, chiffres, tirets)"
    [[ "$REGION" =~ ^[a-z]{2}(-[a-z]+)+-[0-9]$ ]] || echec "REGION invalide dans ${CONFIG} (ex. eu-west-3)"
    schema="s3" ;;
  *) echec "FOURNISSEUR inconnu dans ${CONFIG} : ${FOURNISSEUR} (gcp ou aws)" ;;
esac
[[ -s "$CLE_PUBLIQUE" ]] || echec "clé publique de sauvegarde absente (${CLE_PUBLIQUE})"
for s in backup-postgres.sh verify-backup.sh; do
  [[ -f "${LIB_DIR}/${s}" ]] || echec "${LIB_DIR}/${s} absent : relancez ops/bootstrap/70-backups.sh"
done
for c in gpg curl python3 tar sha256sum; do
  command -v "$c" >/dev/null 2>&1 || echec "commande ${c} introuvable"
done

if [[ "$dry_run" -eq 1 ]]; then
  if [[ "$verifier_acces" -eq 1 ]]; then
    printf "[dry-run] vérifier l'accès de ce serveur à %s://%s\n" "$schema" "$BUCKET"
    exit 0
  fi
  printf '[dry-run] dump %s vers %s/<STAMP>/, vérification%s\n' "$DB_NAME" "$BACKUP_ROOT" "$([[ $restore_test -eq 1 ]] && printf ' + restauration test')"
  printf '[dry-run] archive %s/.data, chiffrement GPG (%s)\n' "$APP_DIR" "$CLE_PUBLIQUE"
  [[ "$envoi" -eq 1 ]] && printf '[dry-run] envoi vers %s://%s/%s/<STAMP>/\n' "$schema" "$BUCKET" "$PREFIXE_OBJET"
  printf '[dry-run] rotation locale : garder les %s sauvegardes les plus récentes\n' "$GARDER_LOCAL"
  exit 0
fi

travail="$(mktemp -d)"
trap 'rm -rf "$travail"' EXIT

# --- Accès au bucket ------------------------------------------------------------

# GCP : jeton du compte de service de la VM, écrit dans un en-tête (fichier 600).
acces_gcp() {
  local jeton
  jeton="$(curl -sf -H 'Metadata-Flavor: Google' \
    'http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token' \
    | python3 -c 'import json,sys; print(json.load(sys.stdin)["access_token"])')" \
    || echec "jeton du compte de service indisponible (VM sans compte de service ?)"
  printf 'Authorization: Bearer %s\n' "$jeton" > "${travail}/entete"
  unset jeton
}

# AWS : identifiants temporaires du rôle de l'instance, lus par IMDSv2.
# L'identifiant et la clé vont dans un fichier de configuration curl (option
# « user »), le jeton de session dans un fichier d'en-tête : rien en argument.
acces_aws() {
  local imds="http://169.254.169.254/latest" role
  curl -sf --connect-timeout 2 --max-time 10 -X PUT -H 'X-aws-ec2-metadata-token-ttl-seconds: 300' "${imds}/api/token" \
    | python3 -c 'import sys; print("X-aws-ec2-metadata-token: " + sys.stdin.read().strip())' \
    > "${travail}/imds" || echec "métadonnées de l'instance (IMDSv2) inaccessibles (guide AWS, étape 1)"
  role="$(curl -sf --connect-timeout 2 --max-time 10 -H @"${travail}/imds" "${imds}/meta-data/iam/security-credentials/" | head -1)" || role=""
  [[ "$role" =~ ^[A-Za-z0-9+=,.@_-]+$ ]] || echec "aucun rôle IAM attaché à l'instance (guide AWS, étape 1 : profil clevones-prod-ec2)"
  curl -sf --connect-timeout 2 --max-time 10 -H @"${travail}/imds" "${imds}/meta-data/iam/security-credentials/${role}" \
    | python3 -c '
import json, sys
d = json.load(sys.stdin)
with open(sys.argv[1], "w") as f:
    f.write("user = \"%s:%s\"\n" % (d["AccessKeyId"], d["SecretAccessKey"]))
with open(sys.argv[2], "w") as f:
    f.write("x-amz-security-token: %s\n" % d["Token"])
' "${travail}/curl-aws" "${travail}/entete" \
    || echec "identifiants temporaires du rôle ${role} indisponibles"
  rm -f "${travail}/imds"
  printf 'ROLE_INSTANCE %s\n' "$role"
}

url_s3() { printf 'https://%s.s3.%s.amazonaws.com/%s' "$BUCKET" "$REGION" "$1"; }

# Requête S3 signée (SigV4) : méthode, chemin, fichier envoyé (ou vide). Affiche le code HTTP.
requete_s3() {
  local methode="$1" chemin="$2" fichier="${3:-}" args=()
  [[ -n "$fichier" ]] && args=(-T "$fichier")
  curl -s -o "${travail}/reponse" -w '%{http_code}' --retry 3 --retry-delay 5 \
    -K "${travail}/curl-aws" --aws-sigv4 "aws:amz:${REGION}:s3" \
    -H @"${travail}/entete" -H 'x-amz-content-sha256: UNSIGNED-PAYLOAD' \
    -X "$methode" "${args[@]}" "$(url_s3 "$chemin")"
}

if [[ "$verifier_acces" -eq 1 ]]; then
  if [[ "$FOURNISSEUR" == "aws" ]]; then
    acces_aws
    # La liste du bucket doit être REFUSÉE : le rôle ne peut qu'écrire.
    code="$(requete_s3 GET "?list-type=2&max-keys=1")"
    case "$code" in
      403) printf 'LECTURE_REFUSEE_OK (le rôle ne peut pas lister le bucket, attendu)\n' ;;
      200) echec "le rôle de l'instance peut LISTER le bucket : la politique est trop large (guide AWS, étape 10.2)" ;;
      301|400) echec "région incorrecte pour ce bucket (REGION=${REGION}, HTTP ${code})" ;;
      404) echec "bucket ${BUCKET} introuvable (HTTP 404)" ;;
      *) echec "réponse inattendue de S3 (HTTP ${code})" ;;
    esac
  else
    acces_gcp
    printf 'JETON_GCP_OK\n'
  fi
  printf 'ACCES_BUCKET_OK %s://%s\n' "$schema" "$BUCKET"
  exit 0
fi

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

# 4. Envoi vers le bucket (Cloud Storage ou S3) -------------------------------
if [[ "$envoi" -eq 1 ]]; then
  if [[ "$FOURNISSEUR" == "aws" ]]; then acces_aws; else acces_gcp; fi
  for f in "${dump}.gpg" "${dossier}/data.tar.gz.gpg" "${dossier}/MANIFEST.sha256"; do
    if [[ "$FOURNISSEUR" == "aws" ]]; then
      code="$(requete_s3 PUT "${PREFIXE_OBJET}/${stamp}/$(basename "$f")" "$f")"
      aide="403 : politique d'écriture du rôle de l'instance (guide AWS, étape 10.2)"
    else
      nom="${PREFIXE_OBJET}%2F${stamp}%2F$(basename "$f")"
      code="$(curl -s -o "${travail}/reponse" -w '%{http_code}' --retry 3 --retry-delay 5 \
        -X POST -H @"${travail}/entete" -H 'Content-Type: application/octet-stream' -T "$f" \
        "https://storage.googleapis.com/upload/storage/v1/b/${BUCKET}/o?uploadType=media&name=${nom}")"
      aide="403 : droits du compte de service ou portée « cloud-platform » de la VM (guide, étape 10)"
    fi
    if [[ "$code" != "200" ]]; then
      echec "envoi de $(basename "$f") refusé (HTTP ${code}). ${aide}."
    fi
    printf 'ENVOI_OK %s://%s/%s/%s/%s\n' "$schema" "$BUCKET" "$PREFIXE_OBJET" "$stamp" "$(basename "$f")"
  done
  rm -f "${travail}/entete" "${travail}/curl-aws"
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
