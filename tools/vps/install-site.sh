#!/usr/bin/env bash
# Step 4 of docs/DEPLOY-VPS.md: serve the course at https://learn.voron-cloud.uk next to Koss.
# Run on the VPS:  curl -sL https://irreligious86.github.io/UAV-Education/tools/vps/install-site.sh | sudo bash
# Idempotent. Touches only: user uaved, /opt/uav-education, /etc/caddy/sites/learn.caddy,
# one import line in /etc/caddy/Caddyfile, and the uav-site-update service and timer.
# Koss files are not changed. If the new Caddy config fails validation, the old one is restored.
set -euo pipefail
RAW=https://raw.githubusercontent.com/irreligious86/UAV-Education/main/tools/vps
REPO=https://github.com/irreligious86/UAV-Education.git
BASE=/opt/uav-education
[ "$(id -u)" -eq 0 ] || { echo "run with sudo"; exit 1; }
command -v git >/dev/null || apt-get install -y -q git

echo "== user and checkout"
id uaved >/dev/null 2>&1 || useradd --system --home-dir "$BASE" --shell /usr/sbin/nologin uaved
mkdir -p "$BASE"; chown uaved:uaved "$BASE"; chmod 755 "$BASE"
if [ ! -d "$BASE/site/.git" ]; then
  sudo -u uaved git clone -q --depth 1 --single-branch --branch main "$REPO" "$BASE/site"
  sudo -u uaved git -C "$BASE/site" submodule -q update --init --depth 1
fi
curl -fsSL "$RAW/update-site.sh" -o "$BASE/update-site.sh"
chown root:root "$BASE/update-site.sh"; chmod 755 "$BASE/update-site.sh"
echo "site at $(sudo -u uaved git -C "$BASE/site" log -1 --format='%h %cd' --date=short)"

echo "== update timer"
cat > /etc/systemd/system/uav-site-update.service <<'U'
[Unit]
Description=Pull the UAV-Education site from GitHub
After=network-online.target
Wants=network-online.target
[Service]
Type=oneshot
User=uaved
ExecStart=/opt/uav-education/update-site.sh
Nice=10
IOSchedulingClass=idle
MemoryMax=200M
TimeoutStartSec=10min
U
cat > /etc/systemd/system/uav-site-update.timer <<'U'
[Unit]
Description=Pull the UAV-Education site every 10 minutes
[Timer]
OnBootSec=2min
OnUnitActiveSec=10min
RandomizedDelaySec=60
[Install]
WantedBy=timers.target
U
systemctl daemon-reload
systemctl enable --now -q uav-site-update.timer

echo "== caddy"
mkdir -p /etc/caddy/sites
cp -a /etc/caddy/Caddyfile "/etc/caddy/Caddyfile.bak-$(date +%Y%m%d-%H%M%S)"
curl -fsSL "$RAW/learn.caddy" -o /etc/caddy/sites/learn.caddy
grep -qxF 'import /etc/caddy/sites/*.caddy' /etc/caddy/Caddyfile || printf '\nimport /etc/caddy/sites/*.caddy\n' >> /etc/caddy/Caddyfile
if caddy validate --adapter caddyfile --config /etc/caddy/Caddyfile >/tmp/caddy-validate.log 2>&1; then
  systemctl reload caddy
  echo "caddy reloaded"
else
  cat /tmp/caddy-validate.log
  last=$(ls -1t /etc/caddy/Caddyfile.bak-* | head -1)
  cp -a "$last" /etc/caddy/Caddyfile; rm -f /etc/caddy/sites/learn.caddy
  echo "caddy config invalid: restored $last, nothing changed"; exit 1
fi

echo "== checks"
sleep 2
code() { curl -sk -o /dev/null -w '%{http_code}' --resolve "$1:443:127.0.0.1" "https://$1$2"; }
echo "learn /            $(code learn.voron-cloud.uk /)"
echo "learn /en/         $(code learn.voron-cloud.uk /en/)"
echo "learn /.git/config $(code learn.voron-cloud.uk /.git/config) (must be 404)"
echo "koss  /health      $(code koss.voron-cloud.uk /health)"
free -h | sed -n 2p
echo "done"
