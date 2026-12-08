#!/usr/bin/env bash
# Step 5 of docs/DEPLOY-VPS.md: accounts backend for learn.voron-cloud.uk on a 1 GB VPS, next to Koss.
# PostgreSQL (Debian) + Supabase Auth + PostgREST, native under systemd, bound to 127.0.0.1.
# Nothing is exposed to the internet by this script: Caddy is not touched.
#
# Run on the VPS:
#   curl -sL https://irreligious86.github.io/UAV-Education/tools/vps/backend/install-backend.sh | sudo bash
#
# Idempotent. Stops at the first failed check. Secrets are generated here and kept in
# /etc/uav-backend (root only); they never leave the server and never go into the repository.
set -euo pipefail
umask 022
AUTH_VER=v2.177.0
PGRST_VER=v12.2.12
SITE=/opt/uav-education/site
B=/opt/uav-backend
ETC=/etc/uav-backend
RAW=https://raw.githubusercontent.com/irreligious86/UAV-Education/main/tools/vps/backend
step() { echo; echo "== $*"; }
die() { echo "STOP: $*"; exit 1; }
[ "$(id -u)" -eq 0 ] || die "run with sudo"
[ -d "$SITE/supabase/migrations" ] || die "site checkout $SITE missing: run install-site.sh first"

step "1/8 packages"
export DEBIAN_FRONTEND=noninteractive
need=""
for p in postgresql python3-venv; do dpkg -s $p >/dev/null 2>&1 || need="$need $p"; done
[ -z "$need" ] || { apt-get update -q; apt-get install -y -q $need; }
PGV=$(ls /etc/postgresql | sort -n | tail -1)
echo "PostgreSQL $PGV"

step "2/8 PostgreSQL sized for 1 GB RAM"
cat > /etc/postgresql/$PGV/main/conf.d/uav.conf <<C
# UAV-Education: small footprint next to Koss (docs/DEPLOY-VPS.md)
listen_addresses = 'localhost'
max_connections = 30
shared_buffers = 64MB
effective_cache_size = 256MB
work_mem = 2MB
maintenance_work_mem = 32MB
wal_buffers = 2MB
max_wal_size = 256MB
C
mkdir -p /etc/systemd/system/postgresql@$PGV-main.service.d
cat > /etc/systemd/system/postgresql@$PGV-main.service.d/memory.conf <<C
[Service]
MemoryHigh=250M
MemoryMax=350M
C
systemctl daemon-reload
systemctl restart postgresql@$PGV-main
sleep 2
sudo -u postgres psql -X -tAc "select 1" >/dev/null || die "PostgreSQL does not answer"

step "3/8 secrets"
install -d -m 750 -o root -g root $ETC
if [ ! -f $ETC/secrets.env ]; then
  ( umask 077; cat > $ETC/secrets.env ) <<S
AUTH_DB_PASSWORD=$(openssl rand -hex 24)
API_DB_PASSWORD=$(openssl rand -hex 24)
JWT_SECRET=$(openssl rand -hex 32)
S
  echo "generated $ETC/secrets.env"
else
  echo "reusing $ETC/secrets.env"
fi
. $ETC/secrets.env
install -d -m 755 $B $B/bin
curl -fsSL "$RAW/jwt.py" -o $B/bin/jwt.py; chmod 755 $B/bin/jwt.py
ANON_KEY=$(python3 $B/bin/jwt.py "$JWT_SECRET" anon)
grep -q '^ANON_KEY=' $ETC/secrets.env || echo "ANON_KEY=$ANON_KEY" >> $ETC/secrets.env
. $ETC/secrets.env

step "4/8 database, roles, schemas"
sudo -u postgres psql -X -tAc "select 1 from pg_database where datname='uav'" | grep -q 1 \
  || sudo -u postgres createdb uav
curl -fsSL "$RAW/bootstrap.sql" | sudo -u postgres psql -X -q -v ON_ERROR_STOP=1 -d uav -f -
sudo -u postgres psql -X -q -v ON_ERROR_STOP=1 -d uav \
  -c "alter role supabase_auth_admin password '$AUTH_DB_PASSWORD'" \
  -c "alter role authenticator password '$API_DB_PASSWORD'"

step "5/8 Supabase Auth $AUTH_VER and PostgREST $PGRST_VER"
id uavapi >/dev/null 2>&1 || useradd --system --home-dir $B --shell /usr/sbin/nologin uavapi
if [ ! -x $B/auth/auth ] || [ "$(cat $B/auth/VERSION 2>/dev/null)" != "$AUTH_VER" ]; then
  rm -rf $B/auth.new; mkdir -p $B/auth.new
  curl -fsSL "https://github.com/supabase/auth/releases/download/$AUTH_VER/auth-$AUTH_VER-x86.tar.gz" | tar xz -C $B/auth.new
  bin=$(find $B/auth.new -maxdepth 2 -type f \( -name auth -o -name gotrue \) | head -1)
  mig=$(find $B/auth.new -maxdepth 2 -type d -name migrations | head -1)
  [ -n "$bin" ] && [ -n "$mig" ] || die "unexpected Auth archive layout: $(ls -R $B/auth.new | head -20)"
  mkdir -p $B/auth.new/final; mv "$bin" $B/auth.new/final/auth; mv "$mig" $B/auth.new/final/migrations
  echo "$AUTH_VER" > $B/auth.new/final/VERSION
  rm -rf $B/auth; mv $B/auth.new/final $B/auth; rm -rf $B/auth.new
fi
if [ ! -x $B/bin/postgrest ] || ! $B/bin/postgrest --version 2>/dev/null | grep -q "${PGRST_VER#v}"; then
  curl -fsSL "https://github.com/PostgREST/postgrest/releases/download/$PGRST_VER/postgrest-$PGRST_VER-linux-static-x86-64.tar.xz" | tar xJ -C $B/bin
fi
chmod 755 $B/auth/auth $B/bin/postgrest
echo "auth: $($B/auth/auth version 2>/dev/null || cat $B/auth/VERSION)"
echo "postgrest: $($B/bin/postgrest --version | head -1)"

step "6/8 configuration and services"
# public sign-up stays off until SMTP is configured (set-smtp.sh), so re-running this keeps that state
SIGNUP_OFF=true; grep -q '^GOTRUE_SMTP_HOST=.\+' $ETC/smtp.env 2>/dev/null && SIGNUP_OFF=false
cat > $ETC/auth.env <<C
GOTRUE_API_HOST=127.0.0.1
PORT=9999
API_EXTERNAL_URL=https://learn.voron-cloud.uk/auth/v1
GOTRUE_DB_DRIVER=postgres
GOTRUE_DB_DATABASE_URL=postgres://supabase_auth_admin:$AUTH_DB_PASSWORD@127.0.0.1:5432/uav?search_path=auth
GOTRUE_DB_MIGRATIONS_PATH=$B/auth/migrations
GOTRUE_DB_MAX_POOL_SIZE=5
GOTRUE_SITE_URL=https://learn.voron-cloud.uk
GOTRUE_URI_ALLOW_LIST=https://learn.voron-cloud.uk/**,https://irreligious86.github.io/UAV-Education/**
GOTRUE_DISABLE_SIGNUP=$SIGNUP_OFF
GOTRUE_JWT_SECRET=$JWT_SECRET
GOTRUE_JWT_EXP=3600
GOTRUE_JWT_AUD=authenticated
GOTRUE_JWT_DEFAULT_GROUP_NAME=authenticated
GOTRUE_JWT_ADMIN_ROLES=service_role
GOTRUE_EXTERNAL_EMAIL_ENABLED=true
GOTRUE_MAILER_AUTOCONFIRM=false
# the links in letters: Auth joins these paths to API_EXTERNAL_URL as absolute paths, so without the /auth/v1
# prefix the link was https://learn.voron-cloud.uk/verify?... — a 404 on the static site (8 December 2026)
GOTRUE_MAILER_URLPATHS_CONFIRMATION=/auth/v1/verify
GOTRUE_MAILER_URLPATHS_INVITE=/auth/v1/verify
GOTRUE_MAILER_URLPATHS_RECOVERY=/auth/v1/verify
GOTRUE_MAILER_URLPATHS_EMAIL_CHANGE=/auth/v1/verify
GOTRUE_PASSWORD_MIN_LENGTH=10
GOTRUE_LOG_LEVEL=info
C
# SMTP settings live in a separate file that step 6 of the deployment fills in.
[ -f $ETC/smtp.env ] || cat > $ETC/smtp.env <<C
# Filled in by Alex in step 6 (docs/DEPLOY-VPS.md). Until then sign-up mails cannot be sent.
GOTRUE_SMTP_HOST=
GOTRUE_SMTP_PORT=587
GOTRUE_SMTP_USER=
GOTRUE_SMTP_PASS=
GOTRUE_SMTP_ADMIN_EMAIL=noreply@voron-cloud.uk
GOTRUE_SMTP_SENDER_NAME=UAV Education
C
cat > $ETC/postgrest.conf <<C
db-uri = "postgres://authenticator:$API_DB_PASSWORD@127.0.0.1:5432/uav"
db-schemas = "public"
db-anon-role = "anon"
db-pool = 5
db-max-rows = 1000
jwt-secret = "$JWT_SECRET"
server-host = "127.0.0.1"
server-port = 3000
log-level = "warn"
C
chown root:uavapi $ETC $ETC/auth.env $ETC/smtp.env $ETC/postgrest.conf
chmod 750 $ETC; chmod 640 $ETC/auth.env $ETC/smtp.env $ETC/postgrest.conf; chmod 600 $ETC/secrets.env

for unit in auth postgrest; do
  if [ $unit = auth ]; then
    exec_start="$B/auth/auth"; env="EnvironmentFile=$ETC/auth.env
EnvironmentFile=$ETC/smtp.env"; wd="WorkingDirectory=$B/auth"; desc="Supabase Auth for UAV-Education"; mem="MemoryHigh=60M
MemoryMax=100M"
  else
    exec_start="$B/bin/postgrest $ETC/postgrest.conf"; env=""; wd="WorkingDirectory=$B"; desc="PostgREST for UAV-Education"; mem="MemoryHigh=80M
MemoryMax=150M"
  fi
  cat > /etc/systemd/system/uav-$unit.service <<U
[Unit]
Description=$desc
After=postgresql.service network-online.target
Requires=postgresql.service
[Service]
User=uavapi
Group=uavapi
$env
$wd
ExecStart=$exec_start
Restart=on-failure
RestartSec=5
$mem
NoNewPrivileges=yes
ProtectSystem=strict
ProtectHome=yes
PrivateTmp=yes
PrivateDevices=yes
ProtectKernelTunables=yes
ProtectControlGroups=yes
RestrictSUIDSGID=yes
[Install]
WantedBy=multi-user.target
U
done
systemctl daemon-reload

step "7/8 Auth schema, then course migrations"
sudo -u uavapi bash -c "set -a; . $ETC/auth.env; set +a; cd $B/auth && exec ./auth migrate" \
  || die "Auth migrations failed (output above)"
sudo -u postgres psql -X -tAc "select count(*) from pg_tables where schemaname='auth'" -d uav | sed 's/^/auth tables: /'
curl -fsSL "$RAW/apply-migrations.sh" -o $B/bin/apply-migrations.sh; chmod 755 $B/bin/apply-migrations.sh
$B/bin/apply-migrations.sh "$SITE/supabase/migrations" || die "course migrations failed (output above)"
systemctl enable --now -q uav-auth uav-postgrest
sleep 3

step "8/8 checks"
fail=0
check() { if eval "$2"; then echo "ok   $1"; else echo "FAIL $1"; fail=1; fi; }
check "Auth health"                 "curl -fsS http://127.0.0.1:9999/health | grep -q '\"name\"'"
check "PostgREST answers anon key"  "[ \$(curl -s -o /dev/null -w '%{http_code}' -H 'apikey: $ANON_KEY' -H 'Authorization: Bearer $ANON_KEY' http://127.0.0.1:3000/) = 200 ]"
check "anon cannot read profiles"   "! curl -s -H 'Authorization: Bearer $ANON_KEY' http://127.0.0.1:3000/profiles | grep -q '\"id\"'"
TOK=$(python3 $B/bin/jwt.py "$JWT_SECRET" authenticated 300 00000000-0000-4000-8000-000000000001)
check "signed-in stranger sees no profiles" "[ \"\$(curl -s -H 'Authorization: Bearer $TOK' http://127.0.0.1:3000/profiles)\" = '[]' ]"
check "forged token rejected"       "[ \$(curl -s -o /dev/null -w '%{http_code}' -H 'Authorization: Bearer ${TOK%.*}.AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA' http://127.0.0.1:3000/profiles) = 401 ]"

echo; echo "== access-rule tests from the repository (separate database uav_rls_test)"
if [ ! -x $B/testenv/bin/pytest ]; then
  python3 -m venv $B/testenv && $B/testenv/bin/pip install -q "psycopg[binary]" pytest
fi
rm -rf /tmp/uav-tests; mkdir -p /tmp/uav-tests; cp -r "$SITE/supabase" /tmp/uav-tests/; chown -R postgres /tmp/uav-tests
rc=0; out=$(cd /tmp/uav-tests && sudo -u postgres env PG_DSN="host=/var/run/postgresql user=postgres" \
  $B/testenv/bin/pytest -q -p no:cacheprovider supabase/tests 2>&1) || rc=$?
echo "$out" | tail -6; [ $rc -eq 0 ] || fail=1
sudo -u postgres dropdb --if-exists uav_rls_test; rm -rf /tmp/uav-tests

echo; echo "== memory"
for s in postgresql@$PGV-main uav-auth uav-postgrest koss-backend caddy; do
  printf '%-22s %s\n' "$s" "$(systemctl show -p MemoryCurrent --value $s 2>/dev/null | awk '{ if ($1 ~ /^[0-9]+$/) printf "%.0f MB", $1/1048576; else print $1 }')"
done
free -h | sed -n 2p
echo
[ $fail -eq 0 ] && echo "BACKEND READY (not exposed yet)" || echo "SOME CHECKS FAILED: send this output"
