#!/usr/bin/env bash
# Étape 10 du guide docs/deploy/NOUVEAU-SERVEUR.md — sauvegardes dès le premier jour.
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

  --bucket NOM            bucket Cloud Storage dédié (ex. clevones-prod-sauvegardes-7k2q)
  --cle-publique FICHIER  clé GPG PUBLIQUE (export ASCII) ; la clé privée ne vient jamais ici
  --sans-premier-test     n'exécute pas la première sauvegarde maintenant
  --dry-run               affiche ce qui serait fait, ne modifie rien
  -h, --help              cette aide
EOF
}

bucket=""
cle=""
premier_test=1
while [[ $# -gt 0 ]]; do
  case "$1" in
    --bucket) bucket="${2:?valeur manquante}"; shift 2 ;;
    --cle-publique) cle="${2:?valeur manquante}"; shift 2 ;;
    --sans-premier-test) premier_test=0; shift ;;
    --dry-run) DRY_RUN=1; shift ;;
    -h|--help) usage; exit 0 ;;
    *) usage >&2; echec "option inconnue : $1" ;;
  esac
done

[[ "$bucket" =~ ^[a-z0-9][a-z0-9._-]{1,61}[a-z0-9]$ ]] || { usage >&2; echec "--bucket : nom de bucket invalide ou absent"; }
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
lancer install -d -m 755 "$CONF_DIR"
installer_fichier "$cle" "${CONF_DIR}/backup-public.asc" 644
ecrire_fichier "${CONF_DIR}/backup.conf" 644 <<EOF
# clevones.com — configuration des sauvegardes (70-backups.sh). Aucun secret.
BUCKET="${bucket}"
CLE_PUBLIQUE="${CONF_DIR}/backup-public.asc"
EMPREINTE="${empreinte}"
EOF

etape "3/6 Scripts de sauvegarde (copie root, hors du dossier de l'application)"
lancer install -d -m 755 "$LIB_DEST"
installer_fichier "${SCRIPT_DIR}/clevones-backup.sh" "${LIB_DEST}/clevones-backup.sh" 755
installer_fichier "${REPO_DIR}/scripts/backup-postgres.sh" "${LIB_DEST}/backup-postgres.sh" 755
installer_fichier "${REPO_DIR}/scripts/verify-backup.sh" "${LIB_DEST}/verify-backup.sh" 755
lancer install -d -m 700 "$BACKUP_ROOT"

etape "4/6 Accès de la VM au bucket"
if [[ "$DRY_RUN" -eq 0 ]]; then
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
printf 'À faire maintenant sur VOTRE ordinateur : télécharger et déchiffrer cette sauvegarde (guide, étape 10, « contrôle hors de Google Cloud »).\n'
