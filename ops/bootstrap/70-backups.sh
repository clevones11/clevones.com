#!/usr/bin/env bash
# Étape 10 des guides docs/deploy/NOUVEAU-SERVEUR.md (GCP, défaut) et
# docs/deploy/NOUVEAU-SERVEUR-AWS.md (--cloud=aws) — sauvegardes dès le premier jour.
# Installe la clé PUBLIQUE de chiffrement, la configuration (sans secret), une
# copie root des scripts de sauvegarde, les unités systemd, active le timer
# quotidien et lance une première sauvegarde avec test de restauration.
set -euo pipefail
umask 022

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=ops/bootstrap/lib/commun.sh
source "${SCRIPT_DIR}/lib/commun.sh"
REPO_DIR="$(cd "${SCRIPT_DIR}/../.." && pwd)"
LIB_DEST="/usr/local/lib/clevones"

usage() {
  cat <<'EOF'
Usage : sudo bash ops/bootstrap/70-backups.sh --bucket NOM --cle-publique FICHIER.asc [options]

  --bucket NOM            bucket dédié, Cloud Storage ou S3 (ex. clevones-prod-sauvegardes-7k2q)
  --cle-publique FICHIER  clé GPG PUBLIQUE (export ASCII) ; la clé privée ne vient jamais ici
  --cloud=gcp|aws         fournisseur (défaut : gcp, ou variable CLOUD_PROVIDER)
  --region REGION         AWS : région du bucket S3 (défaut : région de l'instance)
  --sans-premier-test     n'exécute pas la première sauvegarde maintenant
  --dry-run               affiche ce qui serait fait, ne modifie rien
  -h, --help              cette aide
EOF
}

bucket=""
cle=""
region=""
premier_test=1
while [[ $# -gt 0 ]]; do
  case "$1" in
    --bucket) bucket="${2:?valeur manquante}"; shift 2 ;;
    --cle-publique) cle="${2:?valeur manquante}"; shift 2 ;;
    --cloud=*) CLOUD="${1#*=}"; shift ;;
    --cloud) CLOUD="${2:?valeur manquante}"; shift 2 ;;
    --region) region="${2:?valeur manquante}"; shift 2 ;;
    --sans-premier-test) premier_test=0; shift ;;
    --dry-run) DRY_RUN=1; shift ;;
    -h|--help) usage; exit 0 ;;
    *) usage >&2; echec "option inconnue : $1" ;;
  esac
done

valider_cloud
if [[ "$CLOUD" == "aws" ]]; then
  # S3 : pas de point (le certificat TLS de S3 ne couvre pas un nom pointé).
  [[ "$bucket" =~ ^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$ ]] || { usage >&2; echec "--bucket : nom de bucket S3 invalide ou absent (minuscules, chiffres, tirets)"; }
  if [[ -n "$region" && ! "$region" =~ ^[a-z]{2}(-[a-z]+)+-[0-9]$ ]]; then
    echec "--region attend une région AWS comme eu-west-3"
  fi
else
  [[ "$bucket" =~ ^[a-z0-9][a-z0-9._-]{1,61}[a-z0-9]$ ]] || { usage >&2; echec "--bucket : nom de bucket invalide ou absent"; }
  [[ -z "$region" ]] || echec "--region ne s'utilise qu'avec --cloud=aws"
fi
[[ -n "$cle" && -s "$cle" ]] || { usage >&2; echec "--cle-publique : fichier absent ou vide"; }

exiger_root "$@"
exiger_ubuntu_2404
exiger_commande gpg "sudo apt-get install -y gnupg"
exiger_commande pg_dump "Lancez d'abord : sudo bash ops/bootstrap/10-system.sh"
[[ "$DRY_RUN" -eq 1 ]] && info "MODE DRY-RUN : aucune modification ne sera faite."

etape "1/6 Clé publique de chiffrement"
cles="$(gpg --batch --show-keys --with-colons "$cle" 2>/dev/null || true)"
grep -q '^sec' <<<"$cles" && echec "ce fichier contient une clé PRIVÉE. Supprimez-le de la VM (shred -u ${cle}) et n'envoyez que la clé publique."
grep -q '^pub' <<<"$cles" || echec "aucune clé publique GPG lisible dans ${cle}"
empreinte="$(awk -F: '/^fpr/ {print $10; exit}' <<<"$cles")"
ok "clé publique ${empreinte}"
info "Comparez cette empreinte avec celle affichée sur votre ordinateur (gpg --fingerprint)."

etape "2/6 Configuration /etc/clevones (aucun secret)"
if [[ "$CLOUD" == "aws" && -z "$region" ]]; then
  # Région de l'instance, lue par IMDSv2 (jeton dans un fichier, jamais en argument).
  if [[ "$DRY_RUN" -eq 1 ]]; then
    region="<région de l'instance>"
  else
    entete_imds="$(mktemp)"
    curl -sf --connect-timeout 2 --max-time 10 -X PUT -H 'X-aws-ec2-metadata-token-ttl-seconds: 60' http://169.254.169.254/latest/api/token \
      | python3 -c 'import sys; print("X-aws-ec2-metadata-token: " + sys.stdin.read().strip())' > "$entete_imds" || true
    region="$(curl -sf --connect-timeout 2 --max-time 10 -H @"$entete_imds" http://169.254.169.254/latest/meta-data/placement/region || true)"
    rm -f "$entete_imds"
    [[ "$region" =~ ^[a-z]{2}(-[a-z]+)+-[0-9]$ ]] || echec "région de l'instance illisible (IMDSv2). Indiquez --region <REGION> (guide AWS, étape 10)."
  fi
fi
lancer install -d -m 755 "$CONF_DIR"
installer_fichier "$cle" "${CONF_DIR}/backup-public.asc" 644
if [[ "$CLOUD" == "aws" ]]; then
  ecrire_fichier "${CONF_DIR}/backup.conf" 644 <<EOF
# clevones.com — configuration des sauvegardes (70-backups.sh). Aucun secret.
FOURNISSEUR="aws"
BUCKET="${bucket}"
REGION="${region}"
CLE_PUBLIQUE="${CONF_DIR}/backup-public.asc"
EMPREINTE="${empreinte}"
EOF
else
  ecrire_fichier "${CONF_DIR}/backup.conf" 644 <<EOF
# clevones.com — configuration des sauvegardes (70-backups.sh). Aucun secret.
BUCKET="${bucket}"
CLE_PUBLIQUE="${CONF_DIR}/backup-public.asc"
EMPREINTE="${empreinte}"
EOF
fi

etape "3/6 Scripts de sauvegarde (copie root, hors du dossier de l'application)"
lancer install -d -m 755 "$LIB_DEST"
installer_fichier "${SCRIPT_DIR}/clevones-backup.sh" "${LIB_DEST}/clevones-backup.sh" 755
installer_fichier "${REPO_DIR}/scripts/backup-postgres.sh" "${LIB_DEST}/backup-postgres.sh" 755
installer_fichier "${REPO_DIR}/scripts/verify-backup.sh" "${LIB_DEST}/verify-backup.sh" 755
lancer install -d -m 700 "$BACKUP_ROOT"

etape "4/6 Accès du serveur au bucket"
if [[ "$CLOUD" == "aws" ]]; then
  # Rôle de l'instance : écriture seule. La liste du bucket doit être refusée.
  if [[ "$DRY_RUN" -eq 0 ]]; then
    "${LIB_DEST}/clevones-backup.sh" --verifier-acces | sed 's/^/    /'
  else
    info "[dry-run] vérifier le rôle de l'instance (IMDSv2) et que la liste du bucket est refusée"
  fi
elif [[ "$DRY_RUN" -eq 0 ]]; then
  portees="$(curl -sf -H 'Metadata-Flavor: Google' \
    'http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/scopes' || true)"
  [[ -n "$portees" ]] || echec "aucun compte de service attaché à la VM (guide, étape 1)."
  if ! grep -Eq 'auth/(cloud-platform|devstorage\.read_write|devstorage\.full_control)' <<<"$portees"; then
    echec "la VM n'a pas la portée d'accès « cloud-platform » : arrêtez la VM et modifiez « Champs d'application de l'accès » (guide, étape 10)."
  fi
  compte="$(curl -sf -H 'Metadata-Flavor: Google' \
    'http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/email' || true)"
  ok "compte de service : ${compte:-inconnu}"
else
  info "[dry-run] vérifier la portée du compte de service de la VM"
fi

etape "5/6 Unités systemd"
installer_fichier "${SCRIPT_DIR}/../systemd/clevones-backup.service" /etc/systemd/system/clevones-backup.service 644
installer_fichier "${SCRIPT_DIR}/../systemd/clevones-backup.timer" /etc/systemd/system/clevones-backup.timer 644
if [[ "$DRY_RUN" -eq 0 ]]; then
  systemd-analyze verify /etc/systemd/system/clevones-backup.service /etc/systemd/system/clevones-backup.timer \
    || echec "unités de sauvegarde invalides (systemd-analyze verify)"
fi
lancer systemctl daemon-reload
lancer systemctl enable --now clevones-backup.timer

etape "6/6 Première sauvegarde, avec test de restauration"
if [[ "$premier_test" -eq 0 ]]; then
  avert "première sauvegarde non lancée (--sans-premier-test). Elle reste OBLIGATOIRE avant la mise en production."
elif [[ "$DRY_RUN" -eq 1 ]]; then
  lancer "${LIB_DEST}/clevones-backup.sh" --restore-test
else
  "${LIB_DEST}/clevones-backup.sh" --restore-test | sed 's/^/    /'
  ok "première sauvegarde envoyée et restaurée dans une base temporaire (supprimée ensuite)"
fi

if [[ "$DRY_RUN" -eq 1 ]]; then
  info "dry-run terminé : rien n'a été modifié."
  exit 0
fi
systemctl list-timers clevones-backup.timer --no-pager | sed 's/^/    /'
printf '\nSAUVEGARDES_OK\n'
if [[ "$CLOUD" == "aws" ]]; then
  printf "À faire maintenant sur VOTRE ordinateur : télécharger et déchiffrer cette sauvegarde (guide AWS, étape 10.4, « contrôle hors d'AWS »).\n"
else
  printf 'À faire maintenant sur VOTRE ordinateur : télécharger et déchiffrer cette sauvegarde (guide, étape 10, « contrôle hors de Google Cloud »).\n'
fi
