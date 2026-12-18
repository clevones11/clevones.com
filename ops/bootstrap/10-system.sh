#!/usr/bin/env bash
# Étape 2 du guide docs/deploy/NOUVEAU-SERVEUR.md (GCP) ou NOUVEAU-SERVEUR-AWS.md
# (AWS, --cloud=aws) — socle système.
# Mises à jour, correctifs automatiques, Node.js LTS, PostgreSQL (PGDG),
# Nginx, Certbot, utilisateur applicatif, durcissement SSH, ufw, fail2ban.
# Relançable sans casse. Aucun secret n'est créé ici.
set -euo pipefail
umask 022

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=ops/bootstrap/lib/commun.sh
source "${SCRIPT_DIR}/lib/commun.sh"

usage() {
  cat <<'EOF'
Usage : sudo bash ops/bootstrap/10-system.sh [options]

  --dry-run                  affiche ce qui serait fait, ne modifie rien
  --cloud=gcp|aws            fournisseur (défaut : gcp, ou variable CLOUD_PROVIDER)
  --acces ssm|ssh            AWS seulement. ssm (défaut) : accès par Session
                             Manager, aucun port 22 ouvert dans ufw ;
                             ssh : clé SSH + port 22 (avec --ssh-depuis VOTRE_IP/32)
  --node-major N             version majeure de Node.js (défaut : 22)
  --pg-major N               version majeure de PostgreSQL (défaut : 18)
  --swap TAILLE              crée un fichier d'échange (ex. 2G), utile sur e2-small
  --ssh-depuis CIDR          n'autorise SSH dans ufw que depuis cette plage
                             (ex. 35.235.240.0/20 avec IAP). Défaut : toute source,
                             le filtrage se fait dans le pare-feu du fournisseur.
  --confirme-seconde-session poursuit même si une seule session SSH est détectée
  -h, --help                 cette aide
EOF
}

node_major="$NODE_MAJOR_DEFAUT"
pg_major="$PG_MAJOR_DEFAUT"
swap_taille=""
ssh_depuis=""
confirme_session=0
acces=""

while [[ $# -gt 0 ]]; do
  case "$1" in
    --dry-run) DRY_RUN=1; shift ;;
    --cloud=*) CLOUD="${1#*=}"; shift ;;
    --cloud) CLOUD="${2:?valeur manquante}"; shift 2 ;;
    --acces=*) acces="${1#*=}"; shift ;;
    --acces) acces="${2:?valeur manquante}"; shift 2 ;;
    --node-major) node_major="${2:?valeur manquante}"; shift 2 ;;
    --pg-major) pg_major="${2:?valeur manquante}"; shift 2 ;;
    --swap) swap_taille="${2:?valeur manquante}"; shift 2 ;;
    --ssh-depuis) ssh_depuis="${2:?valeur manquante}"; shift 2 ;;
    --confirme-seconde-session) confirme_session=1; shift ;;
    -h|--help) usage; exit 0 ;;
    *) usage >&2; echec "option inconnue : $1" ;;
  esac
done

[[ "$node_major" =~ ^[0-9]+$ && "$node_major" -ge 20 ]] || echec "--node-major doit être un entier ≥ 20 (package.json exige node >= 20.9.0)"
[[ "$pg_major" =~ ^[0-9]+$ && "$pg_major" -ge 16 ]] || echec "--pg-major doit être un entier ≥ 16"
if [[ -n "$swap_taille" && ! "$swap_taille" =~ ^[0-9]+[MG]$ ]]; then
  echec "--swap attend une taille comme 2G ou 1536M"
fi
if [[ -n "$ssh_depuis" && ! "$ssh_depuis" =~ ^[0-9]{1,3}(\.[0-9]{1,3}){3}/[0-9]{1,2}$ ]]; then
  echec "--ssh-depuis attend une plage IPv4 comme 35.235.240.0/20"
fi

valider_cloud
if [[ -z "$acces" ]]; then
  if [[ "$CLOUD" == "aws" ]]; then acces="ssm"; else acces="ssh"; fi
fi
case "${CLOUD}/${acces}" in
  gcp/ssh|aws/ssh|aws/ssm) ;;
  gcp/*) echec "--acces : sur GCP, seul « ssh » existe (IAP ou clé SSH)" ;;
  *) echec "--acces attend ssm ou ssh" ;;
esac
if [[ "$acces" == "ssm" && -n "$ssh_depuis" ]]; then
  echec "--ssh-depuis n'a pas de sens avec --acces ssm (aucun port 22 ouvert). Utilisez --acces ssh pour l'alternative clé SSH."
fi

exiger_root "$@"
exiger_ubuntu_2404
[[ "$DRY_RUN" -eq 1 ]] && info "MODE DRY-RUN : aucune modification ne sera faite."
info "fournisseur : ${CLOUD}, accès d'administration : ${acces}"

export DEBIAN_FRONTEND=noninteractive
APT=(apt-get -y -q -o Dpkg::Options::=--force-confdef -o Dpkg::Options::=--force-confold)

# --- 1. Mises à jour ----------------------------------------------------------
etape "1/9 Mise à jour complète du système"
lancer "${APT[@]}" update
lancer "${APT[@]}" full-upgrade
lancer "${APT[@]}" install ca-certificates curl gnupg git ufw fail2ban python3-systemd \
  nginx certbot python3-certbot-nginx unattended-upgrades openssl
if [[ -f /var/run/reboot-required ]]; then
  avert "un redémarrage est demandé par les mises à jour : finissez ce script, puis « sudo reboot » et reconnectez-vous."
fi

# --- 2. Correctifs de sécurité automatiques -----------------------------------
etape "2/9 Correctifs de sécurité automatiques (unattended-upgrades)"
ecrire_fichier /etc/apt/apt.conf.d/20auto-upgrades 644 <<'EOF'
APT::Periodic::Update-Package-Lists "1";
APT::Periodic::Unattended-Upgrade "1";
APT::Periodic::AutocleanInterval "7";
EOF
ecrire_fichier /etc/apt/apt.conf.d/52clevones-unattended 644 <<'EOF'
// Redémarrage de la VM : toujours décidé à la main (guide, étape 2).
Unattended-Upgrade::Automatic-Reboot "false";
Unattended-Upgrade::Remove-Unused-Dependencies "true";
EOF
lancer systemctl enable --now unattended-upgrades

# --- 3. Fichier d'échange (optionnel) -----------------------------------------
etape "3/9 Fichier d'échange"
if [[ -z "$swap_taille" ]]; then
  info "aucun demandé (--swap). Recommandé seulement sur une VM de 2 Go."
elif grep -qx /swapfile <<<"$(swapon --show=NAME --noheadings)"; then
  ok "/swapfile déjà actif"
else
  lancer fallocate -l "$swap_taille" /swapfile
  lancer chmod 600 /swapfile
  lancer mkswap /swapfile
  lancer swapon /swapfile
  if ! grep -q '^/swapfile ' /etc/fstab; then
    if [[ "$DRY_RUN" -eq 1 ]]; then
      info "[dry-run] ajouter /swapfile à /etc/fstab"
    else
      printf '/swapfile none swap sw 0 0\n' >> /etc/fstab
    fi
  fi
fi

# --- 4. Node.js (dépôt officiel NodeSource, clé vérifiée par apt) -------------
etape "4/9 Node.js ${node_major}.x (NodeSource)"
ecrire_fichier /etc/apt/sources.list.d/nodesource.list 644 <<EOF
deb [signed-by=/etc/apt/keyrings/nodesource.gpg] https://deb.nodesource.com/node_${node_major}.x nodistro main
EOF
if [[ ! -s /etc/apt/keyrings/nodesource.gpg ]]; then
  if [[ "$DRY_RUN" -eq 1 ]]; then
    info "[dry-run] télécharger la clé NodeSource vers /etc/apt/keyrings/nodesource.gpg"
  else
    install -d -m 755 /etc/apt/keyrings
    curl -fsSL https://deb.nodesource.com/gpgkey/nodesource-repo.gpg.key | gpg --dearmor -o /etc/apt/keyrings/nodesource.gpg
    chmod 644 /etc/apt/keyrings/nodesource.gpg
  fi
fi
lancer "${APT[@]}" update
lancer "${APT[@]}" install nodejs
if [[ "$DRY_RUN" -eq 0 ]]; then
  version_node="$(node -v)"
  [[ "$version_node" == "v${node_major}."* ]] || echec "Node.js installé (${version_node}) ne correspond pas à la version demandée (${node_major}.x)"
  node -e 'const [a,b]=process.versions.node.split(".").map(Number); process.exit(a>20||(a===20&&b>=9)?0:1)' \
    || echec "Node.js ${version_node} ne respecte pas « engines » de package.json (>= 20.9.0)"
  ok "Node.js ${version_node}, npm $(npm -v)"
fi

# --- 5. PostgreSQL (dépôt officiel PGDG, aligné sur la CI) --------------------
etape "5/9 PostgreSQL ${pg_major} (dépôt PGDG)"
ecrire_fichier /etc/apt/sources.list.d/pgdg.list 644 <<'EOF'
deb [signed-by=/usr/share/postgresql-common/pgdg/apt.postgresql.org.asc] https://apt.postgresql.org/pub/repos/apt noble-pgdg main
EOF
if [[ ! -s /usr/share/postgresql-common/pgdg/apt.postgresql.org.asc ]]; then
  if [[ "$DRY_RUN" -eq 1 ]]; then
    info "[dry-run] télécharger la clé PGDG"
  else
    install -d -m 755 /usr/share/postgresql-common/pgdg
    curl -fsSL -o /usr/share/postgresql-common/pgdg/apt.postgresql.org.asc https://www.postgresql.org/media/keys/ACCC4CF8.asc
  fi
fi
lancer "${APT[@]}" update
lancer "${APT[@]}" install "postgresql-${pg_major}" "postgresql-client-${pg_major}"
if [[ "$DRY_RUN" -eq 0 ]]; then
  autres="$(pg_lsclusters --no-header 2>/dev/null | awk -v m="$pg_major" '$1 != m {print $1"/"$2}')"
  [[ -z "$autres" ]] || avert "autre(s) cluster(s) PostgreSQL présent(s) : ${autres}. Vérifiez « pg_lsclusters » : un seul doit écouter sur 5432."
  lancer systemctl enable --now postgresql
  ecoute="$(sudo -u postgres psql -Atqc 'SHOW listen_addresses;')"
  if [[ "$ecoute" != "localhost" && "$ecoute" != "127.0.0.1" ]]; then
    sudo -u postgres psql -qc "ALTER SYSTEM SET listen_addresses = 'localhost';"
    systemctl restart postgresql
    ecoute="$(sudo -u postgres psql -Atqc 'SHOW listen_addresses;')"
  fi
  [[ "$ecoute" == "localhost" || "$ecoute" == "127.0.0.1" ]] || echec "listen_addresses vaut « ${ecoute} » au lieu de localhost"
  ok "listen_addresses = ${ecoute}"
  chiffrement="$(sudo -u postgres psql -Atqc 'SHOW password_encryption;')"
  [[ "$chiffrement" == "scram-sha-256" ]] || echec "password_encryption vaut « ${chiffrement} » (attendu scram-sha-256)"
  hba="$(sudo -u postgres psql -Atqc 'SHOW hba_file;')"
  regles_trust="$(awk '$1 !~ /^#/ && $1 ~ /^host/ && $NF == "trust"' "$hba")"
  if [[ -n "$regles_trust" ]]; then
    echec "pg_hba.conf (${hba}) contient une règle « host … trust ». Remplacez-la par scram-sha-256."
  fi
  ok "pg_hba.conf sans « trust » réseau"
fi

# --- 6. Utilisateur applicatif ------------------------------------------------
etape "6/9 Utilisateur système « ${CLEVONES_USER} » (sans sudo, sans connexion SSH)"
if id "$CLEVONES_USER" >/dev/null 2>&1; then
  ok "utilisateur ${CLEVONES_USER} déjà présent"
else
  lancer useradd --system --create-home --home-dir "$CLEVONES_HOME" --shell /usr/sbin/nologin "$CLEVONES_USER"
fi
if [[ "$DRY_RUN" -eq 0 ]]; then
  chmod 750 "$CLEVONES_HOME"
  groupes=" $(id -nG "$CLEVONES_USER") "
  if [[ "$groupes" =~ \ (sudo|admin|wheel|google-sudoers)\  ]]; then
    echec "l'utilisateur ${CLEVONES_USER} appartient à un groupe d'administration. Retirez-le : sudo gpasswd -d ${CLEVONES_USER} <groupe>"
  fi
  ok "${CLEVONES_USER} sans groupe d'administration ($(id -nG "$CLEVONES_USER"))"
fi
lancer install -d -m 750 -o "$CLEVONES_USER" -g "$CLEVONES_USER" "${CLEVONES_HOME}/apps"

# --- 7. Durcissement SSH ------------------------------------------------------
etape "7/9 Durcissement SSH"
if [[ "$acces" == "ssm" ]]; then
  info "accès par Session Manager : ni SSH ni ufw ne peuvent couper cette session (l'agent SSM sort en HTTPS)."
else
  exiger_seconde_session "$confirme_session"
fi
# Le nom 10-… est lu avant 60-cloudimg-settings.conf : la première valeur gagne.
ecrire_fichier /etc/ssh/sshd_config.d/10-clevones-hardening.conf 644 <<'EOF'
# clevones.com — guide docs/deploy/NOUVEAU-SERVEUR.md, étape 2.
PermitRootLogin no
PasswordAuthentication no
KbdInteractiveAuthentication no
PubkeyAuthentication yes
MaxAuthTries 3
LoginGraceTime 30
X11Forwarding no
EOF
if [[ "$DRY_RUN" -eq 1 ]]; then
  info "[dry-run] créer /run/sshd, vérifier la configuration (sshd -t), puis recharger ssh.service s'il tourne"
else
  # /run/sshd est créé ici avant « sshd -t » et « sshd -T » (activation par socket).
  appliquer_config_ssh /run/sshd
  effectif="$(sshd -T 2>/dev/null | grep -Ei '^(permitrootlogin|passwordauthentication) ' | tr '\n' ' ')"
  [[ "$effectif" == *"permitrootlogin no"* && "$effectif" == *"passwordauthentication no"* ]] \
    || echec "réglages SSH effectifs inattendus : ${effectif}"
  ok "SSH : ${effectif}"
  if [[ "$acces" == "ssh" ]]; then
    info "Vérifiez MAINTENANT depuis votre ordinateur qu'une NOUVELLE connexion SSH fonctionne, avant de fermer quoi que ce soit."
  fi
fi

# --- 8. Pare-feu ufw ----------------------------------------------------------
if [[ "$acces" == "ssm" ]]; then
  etape "8/9 Pare-feu ufw : entrée refusée sauf 80 et 443 (aucun SSH)"
else
  etape "8/9 Pare-feu ufw : entrée refusée sauf SSH, 80 et 443"
  exiger_seconde_session "$confirme_session"
fi
lancer ufw default deny incoming
lancer ufw default allow outgoing
if [[ "$acces" == "ssm" ]]; then
  # Retire une éventuelle ouverture SSH laissée par une exécution précédente.
  if [[ "$DRY_RUN" -eq 0 ]] && grep -Eq '^22(/tcp)? ' <<<"$(ufw status)"; then
    ufw status numbered | awk -F'[][]' '/ 22(\/tcp)? / {print $2}' | sort -rn | while read -r n; do
      ufw --force delete "$n"
    done
  fi
  info "SSH non autorisé dans ufw (accès par Session Manager)"
elif [[ -n "$ssh_depuis" ]]; then
  lancer ufw allow from "$ssh_depuis" to any port 22 proto tcp
else
  lancer ufw allow 22/tcp
fi
lancer ufw allow 80/tcp
lancer ufw allow 443/tcp
lancer ufw --force enable

# --- 9. fail2ban --------------------------------------------------------------
etape "9/9 fail2ban (sshd, nginx-limit-req)"
# GCP : 35.235.240.0/20 est la plage d'IAP. Toutes les connexions SSH par IAP
# en viennent ; bannir une de ces adresses pourrait couper l'accès du
# propriétaire. AWS : aucune plage à exempter (Session Manager ne passe pas par SSH).
ignorer="127.0.0.1/8 ::1"
[[ "$CLOUD" == "gcp" ]] && ignorer="${ignorer} 35.235.240.0/20"
ecrire_fichier /etc/fail2ban/jail.d/clevones.local 644 <<EOF
[DEFAULT]
bantime = 1h
findtime = 10m
maxretry = 5
backend = systemd
ignoreip = ${ignorer}

[sshd]
enabled = true

[nginx-limit-req]
enabled = true
backend = auto
port = http,https
logpath = /var/log/nginx/error.log
maxretry = 10
EOF
lancer systemctl enable fail2ban
lancer systemctl restart fail2ban

# --- Récapitulatif ------------------------------------------------------------
etape "Récapitulatif"
if [[ "$DRY_RUN" -eq 1 ]]; then
  info "dry-run terminé : rien n'a été modifié."
  exit 0
fi
sleep 2
# shellcheck disable=SC1091
printf '    %-22s %s\n' "Système" "$(. /etc/os-release && printf '%s' "$PRETTY_NAME")"
printf '    %-22s %s\n' "Node.js / npm" "$(node -v) / $(npm -v)"
printf '    %-22s %s\n' "PostgreSQL" "$(sudo -u postgres psql -Atqc 'SHOW server_version;')"
printf '    %-22s %s\n' "pg_dump" "$(pg_dump --version)"
printf '    %-22s %s\n' "Nginx" "$(nginx -v 2>&1)"
printf '    %-22s %s\n' "Certbot" "$(certbot --version 2>&1)"
printf '    %-22s %s\n' "Git" "$(git --version)"
printf '    %-22s %s\n' "unattended-upgrades" "$(systemctl is-active unattended-upgrades)"
printf '    %-22s %s\n' "fail2ban" "$(systemctl is-active fail2ban) — prisons : $(fail2ban-client status 2>/dev/null | awk -F': *' '/Jail list/ {print $2}')"
printf '    %-22s %s\n' "ufw" "$(ufw status | head -1)"
ufw status | sed -n '4,$p' | sed 's/^/                           /'
if [[ "$CLOUD" == "aws" ]]; then
  agent_ssm="$(systemctl is-active snap.amazon-ssm-agent.amazon-ssm-agent.service 2>/dev/null || true)"
  printf '    %-22s %s\n' "Agent SSM" "${agent_ssm:-absent}"
  [[ "$agent_ssm" == "active" ]] || avert "agent SSM inactif : Session Manager ne fonctionnera pas (guide AWS, étape 1)."
fi
ecoute_pg="$(ss -Hltn '( sport = :5432 )' | awk '{print $4}' | sort -u | tr '\n' ' ')"
printf '    %-22s %s\n' "PostgreSQL écoute sur" "${ecoute_pg:-rien}"
for adresse in $ecoute_pg; do
  case "$adresse" in
    127.0.0.1:5432|\[::1\]:5432) ;;
    *) echec "PostgreSQL écoute sur ${adresse} : seul 127.0.0.1 / [::1] est accepté" ;;
  esac
done
printf '\nSOCLE_SYSTEME_OK\n'
printf 'Étape suivante : sudo bash ops/bootstrap/20-database.sh\n'
