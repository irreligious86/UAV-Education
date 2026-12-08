#!/usr/bin/env bash
# Step 6 of docs/DEPLOY-VPS.md: put the Brevo SMTP key into /etc/uav-backend/smtp.env and restart Auth.
# The key is read from the keyboard without echo; it is never printed, logged or sent anywhere else.
# Run on the VPS (needs a terminal, so not piped into bash):
#   curl -sL https://irreligious86.github.io/UAV-Education/tools/vps/backend/set-smtp.sh -o /tmp/set-smtp.sh && sudo bash /tmp/set-smtp.sh
set -euo pipefail
ETC=/etc/uav-backend
[ "$(id -u)" -eq 0 ] || { echo "run with sudo"; exit 1; }
[ -f $ETC/auth.env ] || { echo "backend not installed: run install-backend.sh first"; exit 1; }
HOST=smtp-relay.brevo.com
PORT=587
USER_DEFAULT=c69b06001@smtp-brevo.com
read -r -p "SMTP login [$USER_DEFAULT]: " SMTP_USER
SMTP_USER=${SMTP_USER:-$USER_DEFAULT}
read -r -s -p "SMTP key (paste, nothing will show): " SMTP_PASS; echo
[ ${#SMTP_PASS} -ge 20 ] || { echo "that does not look like a Brevo SMTP key (too short); nothing changed"; exit 1; }
( umask 027
  cat > $ETC/smtp.env.new <<C
# Brevo SMTP for Supabase Auth (written by set-smtp.sh on $(date -u +%F))
GOTRUE_SMTP_HOST=$HOST
GOTRUE_SMTP_PORT=$PORT
GOTRUE_SMTP_USER=$SMTP_USER
GOTRUE_SMTP_PASS=$SMTP_PASS
GOTRUE_SMTP_ADMIN_EMAIL=noreply@voron-cloud.uk
GOTRUE_SMTP_SENDER_NAME=UAV Education
GOTRUE_SMTP_MAX_FREQUENCY=60s
C
)
unset SMTP_PASS
chown root:uavapi $ETC/smtp.env.new; chmod 640 $ETC/smtp.env.new
mv -f $ETC/smtp.env.new $ETC/smtp.env
echo "== testing the SMTP login (no mail is sent)"
python3 - "$HOST" "$PORT" <<'P' || { echo "SMTP login FAILED: check the key in Brevo (SMTP & API) and run this script again"; exit 1; }
import smtplib, sys
env = dict(l.split("=", 1) for l in open("/etc/uav-backend/smtp.env").read().splitlines() if "=" in l and not l.startswith("#"))
s = smtplib.SMTP(sys.argv[1], int(sys.argv[2]), timeout=20); s.starttls(); s.login(env["GOTRUE_SMTP_USER"], env["GOTRUE_SMTP_PASS"]); s.quit()
print("SMTP login ok (a login is not a delivery: run test-mail.sh <address> to send one real letter — a new Brevo account answers 502 until its SMTP is activated)")
P
sed -i 's/^GOTRUE_DISABLE_SIGNUP=.*/GOTRUE_DISABLE_SIGNUP=false/' $ETC/auth.env   # sign-up opens once mail works
systemctl restart uav-auth; sleep 2
systemctl is-active --quiet uav-auth && curl -fsS http://127.0.0.1:9999/health >/dev/null && echo "Auth restarted with SMTP: ok, public sign-up: on"
