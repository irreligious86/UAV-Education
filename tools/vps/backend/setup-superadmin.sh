#!/usr/bin/env bash
# Step 7 of docs/DEPLOY-VPS.md, before SMTP exists:
#   1. public sign-up stays OFF until SMTP is configured (set-smtp.sh turns it on);
#   2. creates the owner's account through the Auth admin API on localhost, email marked confirmed;
#   3. makes it the superadmin (bootstrap_superadmin, refuses if one exists);
#   4. proves it end to end: password login -> token -> PostgREST my_role() = superadmin;
#   5. exposes /auth/v1 and /rest/v1 on learn.voron-cloud.uk through Caddy (rollback on bad config);
#   6. prints the public anon key for assets/backend-config.js.
# The password is typed without echo and goes only to the local Auth service.
# Run on the VPS (needs a terminal):
#   curl -sL https://irreligious86.github.io/UAV-Education/tools/vps/backend/setup-superadmin.sh -o /tmp/sa.sh && sudo bash /tmp/sa.sh
set -euo pipefail
umask 022
ETC=/etc/uav-backend
B=/opt/uav-backend
RAW=https://raw.githubusercontent.com/irreligious86/UAV-Education/main/tools/vps
die() { echo "STOP: $*"; exit 1; }
[ "$(id -u)" -eq 0 ] || die "run with sudo"
[ -f $ETC/secrets.env ] || die "backend not installed: run install-backend.sh first"
. $ETC/secrets.env
psql_uav() { sudo -u postgres psql -X -q -v ON_ERROR_STOP=1 -d uav "$@"; }

echo "== 1/5 sign-up closed until SMTP works"
if ! grep -q '^GOTRUE_SMTP_HOST=.\+' $ETC/smtp.env 2>/dev/null; then
  sed -i 's/^GOTRUE_DISABLE_SIGNUP=.*/GOTRUE_DISABLE_SIGNUP=true/' $ETC/auth.env
  systemctl restart uav-auth; sleep 2
  echo "public sign-up: off (set-smtp.sh turns it on)"
fi
curl -fsS http://127.0.0.1:9999/health >/dev/null || die "Auth is not running"

if [ -n "$(psql_uav -tA -c "select 1 from public.profiles where role = 'superadmin'")" ]; then
  echo "== 2-3/5 a superadmin already exists: skipping account creation"
  SA_EMAIL=$(psql_uav -tA -c "select email from public.profiles where role = 'superadmin'")
  read -r -s -p "Password of the superadmin account (for the end-to-end check): " SA_PASS; echo
else
  echo "== 2/5 superadmin account"
  read -r -p "Your email: " SA_EMAIL
  [[ "$SA_EMAIL" == *@*.* ]] || die "that is not an email address"
  read -r -p "Username, 3-32 of a-z 0-9 _ [alex_voron]: " SA_USER; SA_USER=${SA_USER:-alex_voron}
  [[ "$SA_USER" =~ ^[a-z0-9_]{3,32}$ ]] || die "username must be 3-32 characters: a-z, 0-9, _"
  while :; do
    read -r -s -p "Password (min 8, nothing will show): " SA_PASS; echo
    read -r -s -p "Same password again: " SA_PASS2; echo
    [ "$SA_PASS" = "$SA_PASS2" ] && [ ${#SA_PASS} -ge 8 ] && break
    echo "passwords differ or shorter than 8; try again"
  done
  unset SA_PASS2
  SERVICE_KEY=$(python3 $B/bin/jwt.py "$JWT_SECRET" service_role 300)
  SA_EMAIL="$SA_EMAIL" SA_USER="$SA_USER" SA_PASS="$SA_PASS" SERVICE_KEY="$SERVICE_KEY" python3 - <<'P' || die "account not created (message above)"
import json, os, urllib.request, urllib.error
body = {"email": os.environ["SA_EMAIL"], "password": os.environ["SA_PASS"], "email_confirm": True,
        "user_metadata": {"username": os.environ["SA_USER"]}}
req = urllib.request.Request("http://127.0.0.1:9999/admin/users", json.dumps(body).encode(), method="POST",
      headers={"Content-Type": "application/json", "Authorization": "Bearer " + os.environ["SERVICE_KEY"]})
try:
    u = json.load(urllib.request.urlopen(req, timeout=15))
    print("account created, confirmed:", bool(u.get("email_confirmed_at")))
except urllib.error.HTTPError as e:
    print("Auth answered", e.code, e.read().decode()[:300]); raise SystemExit(1)
P
  unset SERVICE_KEY
  echo "== 3/5 superadmin role"
  echo "select public.bootstrap_superadmin(:'em', :'un');" | psql_uav -v em="$SA_EMAIL" -v un="$SA_USER" >/dev/null \
    || die "bootstrap_superadmin refused (message above)"
  psql_uav -tA -c "select 'role: ' || role || ', username: ' || username from public.profiles where role = 'superadmin'"
fi

echo "== 4/5 end-to-end: login, token, database rules"
SA_EMAIL="$SA_EMAIL" SA_PASS="$SA_PASS" ANON_KEY="$ANON_KEY" python3 - <<'P' || die "end-to-end check failed (message above)"
import json, os, urllib.request
def call(url, data=None, token=None):
    h = {"Content-Type": "application/json", "apikey": os.environ["ANON_KEY"]}
    if token: h["Authorization"] = "Bearer " + token
    r = urllib.request.Request(url, json.dumps(data).encode() if data is not None else None, headers=h,
                               method="POST" if data is not None else "GET")
    return json.load(urllib.request.urlopen(r, timeout=15))
t = call("http://127.0.0.1:9999/token?grant_type=password", {"email": os.environ["SA_EMAIL"], "password": os.environ["SA_PASS"]})
tok = t["access_token"]; print("login ok")
role = call("http://127.0.0.1:3000/rpc/my_role", {}, tok); print("my_role() through PostgREST:", role)
me = call("http://127.0.0.1:3000/profiles?select=username,role", None, tok); print("own profile visible:", me)
assert role == "superadmin", "expected superadmin"
P
unset SA_PASS

echo "== 5/5 expose /auth/v1 and /rest/v1 on learn.voron-cloud.uk"
cp -a /etc/caddy/sites/learn.caddy "/etc/caddy/learn.caddy.bak-$(date +%Y%m%d-%H%M%S)"   # outside the import glob
curl -fsSL "$RAW/learn.caddy" -o /etc/caddy/sites/learn.caddy
if caddy validate --adapter caddyfile --config /etc/caddy/Caddyfile >/tmp/caddy-validate.log 2>&1; then
  systemctl reload caddy; echo "caddy reloaded"
else
  cat /tmp/caddy-validate.log; cp -a "$(ls -1t /etc/caddy/learn.caddy.bak-* | head -1)" /etc/caddy/sites/learn.caddy
  die "new Caddy config invalid: previous one restored"
fi
sleep 2
code() { curl -sk -o /dev/null -w '%{http_code}' "$@"; }
L=(--resolve learn.voron-cloud.uk:443:127.0.0.1)
echo "site /             $(code "${L[@]}" https://learn.voron-cloud.uk/)"
echo "auth /health       $(code "${L[@]}" https://learn.voron-cloud.uk/auth/v1/health)"
echo "rest / (anon key)  $(code "${L[@]}" -H "apikey: $ANON_KEY" -H "Authorization: Bearer $ANON_KEY" https://learn.voron-cloud.uk/rest/v1/)"
echo "sign-up while off  $(code "${L[@]}" -X POST -H 'Content-Type: application/json' -d '{"email":"probe@example.org","password":"probe-pass-123"}' https://learn.voron-cloud.uk/auth/v1/signup) (expect 422 or 403)"
echo "koss /health       $(code --resolve koss.voron-cloud.uk:443:127.0.0.1 https://koss.voron-cloud.uk/health)"
echo
echo "PUBLIC anon key (safe to share, goes into assets/backend-config.js):"
echo "$ANON_KEY"
