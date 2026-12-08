#!/usr/bin/env bash
# Pull the site now, report why the 10-minute timer did not, and install the current Caddy block.
# Run on the VPS:  curl -sL https://irreligious86.github.io/UAV-Education/tools/vps/refresh-web.sh | sudo bash
set -euo pipefail
RAW=https://raw.githubusercontent.com/irreligious86/UAV-Education/main/tools/vps
echo "== timer"
systemctl is-enabled uav-site-update.timer || true
systemctl list-timers uav-site-update.timer --no-pager | sed -n 1,2p
echo "== last runs of the update service"
journalctl -u uav-site-update --no-pager -n 12 | tail -12 || true
echo "== update now"
curl -fsSL "$RAW/update-site.sh" -o /opt/uav-education/update-site.sh && chmod 755 /opt/uav-education/update-site.sh
systemctl start uav-site-update && echo "update service: ok" || { echo "update service FAILED:"; journalctl -u uav-site-update --no-pager -n 20 | tail -20; }
sudo -u uaved git -C /opt/uav-education/site log -1 --format='site now at %h %cd %s' --date=iso
echo "== database migrations"
if [ -x /opt/uav-backend/bin/health.sh ]; then
  # upkeep installed (install-upkeep.sh): bring its scripts up to date as well
  for f in backend/apply-migrations.sh upkeep/backup.sh upkeep/health.sh; do
    curl -fsSL "$RAW/$f" -o "/opt/uav-backend/bin/$(basename "$f").new" && bash -n "/opt/uav-backend/bin/$(basename "$f").new" \
      && chmod 755 "/opt/uav-backend/bin/$(basename "$f").new" && mv "/opt/uav-backend/bin/$(basename "$f").new" "/opt/uav-backend/bin/$(basename "$f")"
  done
fi
if [ -x /opt/uav-backend/bin/apply-migrations.sh ]; then
  /opt/uav-backend/bin/apply-migrations.sh /opt/uav-education/site/supabase/migrations
else
  echo "backend not installed: skipped"
fi
echo "== caddy block"
cp -a /etc/caddy/sites/learn.caddy "/etc/caddy/learn.caddy.bak-$(date +%Y%m%d-%H%M%S)"
curl -fsSL "$RAW/learn.caddy" -o /etc/caddy/sites/learn.caddy
if caddy validate --adapter caddyfile --config /etc/caddy/Caddyfile >/tmp/caddy-validate.log 2>&1; then
  systemctl reload caddy; echo "caddy reloaded"
else
  cat /tmp/caddy-validate.log; cp -a "$(ls -1t /etc/caddy/learn.caddy.bak-* | head -1)" /etc/caddy/sites/learn.caddy
  echo "STOP: new Caddy config invalid, previous restored"; exit 1
fi
sleep 2
c() { curl -sk -o /dev/null -w '%{http_code}' --resolve learn.voron-cloud.uk:443:127.0.0.1 "$@"; }
# Auth rate limits per visitor (audit A-037): Caddy now sends the visitor's address in X-Client-IP (learn.caddy);
# tell Auth to limit on it. Not a secret; idempotent; Auth is restarted only when the line changes.
if [ -f /etc/uav-backend/auth.env ] && ! grep -qx 'GOTRUE_RATE_LIMIT_HEADER=X-Client-IP' /etc/uav-backend/auth.env; then
  sed -i '/^GOTRUE_RATE_LIMIT_HEADER=/d' /etc/uav-backend/auth.env
  echo 'GOTRUE_RATE_LIMIT_HEADER=X-Client-IP' >> /etc/uav-backend/auth.env
  systemctl restart uav-auth; sleep 2
  echo "auth rate-limit header set, auth restarted: $(systemctl is-active uav-auth)"
fi
# Links in Auth's letters (8 December 2026): they pointed at /verify on the static site, a 404; they must point at
# /auth/v1/verify, which Caddy proxies to Auth. Not a secret; idempotent; Auth restarts only when a line is added.
if [ -f /etc/uav-backend/auth.env ]; then
  changed=0
  for k in CONFIRMATION INVITE RECOVERY EMAIL_CHANGE; do
    grep -qx "GOTRUE_MAILER_URLPATHS_$k=/auth/v1/verify" /etc/uav-backend/auth.env && continue
    sed -i "/^GOTRUE_MAILER_URLPATHS_$k=/d" /etc/uav-backend/auth.env
    echo "GOTRUE_MAILER_URLPATHS_$k=/auth/v1/verify" >> /etc/uav-backend/auth.env; changed=1
  done
  if [ "$changed" = 1 ]; then systemctl restart uav-auth; sleep 2; echo "mail link paths set, auth restarted: $(systemctl is-active uav-auth)"; fi
  echo "mail link paths:   $(grep -c '^GOTRUE_MAILER_URLPATHS_.*=/auth/v1/verify$' /etc/uav-backend/auth.env) (must be 4)"
fi
# Minimum password length (Alex, 8 December 2026): 8, the page checks the same (account.js MIN_PASSWORD).
if [ -f /etc/uav-backend/auth.env ] && ! grep -qx 'GOTRUE_PASSWORD_MIN_LENGTH=8' /etc/uav-backend/auth.env; then
  sed -i '/^GOTRUE_PASSWORD_MIN_LENGTH=/d' /etc/uav-backend/auth.env
  echo 'GOTRUE_PASSWORD_MIN_LENGTH=8' >> /etc/uav-backend/auth.env
  systemctl restart uav-auth; sleep 2
  echo "password minimum set to 8, auth restarted: $(systemctl is-active uav-auth)"
fi
echo "password minimum:  $(grep -h '^GOTRUE_PASSWORD_MIN_LENGTH=' /etc/uav-backend/auth.env 2>/dev/null | cut -d= -f2) (must be 8)"
echo "rate-limit header: $(grep -h '^GOTRUE_RATE_LIMIT_HEADER=' /etc/uav-backend/auth.env 2>/dev/null | cut -d= -f2 || true) (must be X-Client-IP)"
echo "config enabled:    $(curl -sk --resolve learn.voron-cloud.uk:443:127.0.0.1 https://learn.voron-cloud.uk/assets/backend-config.js | grep -cE '^[[:space:]]*enabled: true') (must be 1)"
echo "CORS preflight:    $(c -X OPTIONS -H 'Origin: https://learn.voron-cloud.uk' -H 'Access-Control-Request-Method: POST' https://learn.voron-cloud.uk/auth/v1/token) (must be 204)"
echo "auth /health:      $(c https://learn.voron-cloud.uk/auth/v1/health)"
echo "koss /health:      $(curl -sk -o /dev/null -w '%{http_code}' --resolve koss.voron-cloud.uk:443:127.0.0.1 https://koss.voron-cloud.uk/health)"
if [ -x /opt/uav-backend/bin/health.sh ]; then
  echo "== health"; /opt/uav-backend/bin/health.sh || true
else
  echo "== upkeep not installed yet: curl -sL $RAW/install-upkeep.sh | sudo bash"
fi
