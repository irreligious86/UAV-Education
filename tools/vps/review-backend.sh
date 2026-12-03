#!/usr/bin/env bash
# Read-only review of the live accounts backend (plan queue P5). Changes nothing, prints no secrets.
# Run on the VPS and send the output back:
#   curl -sL https://raw.githubusercontent.com/irreligious86/UAV-Education/main/tools/vps/review-backend.sh | sudo bash
set -uo pipefail
H=learn.voron-cloud.uk
c() { curl -sk --max-time 10 --resolve $H:443:127.0.0.1 "$@"; }
ANON=$(grep -o 'anonKey: *"[^"]*"' /opt/uav-education/site/assets/backend-config.js | cut -d'"' -f2)
sql() { sudo -u postgres psql -X -tA -d uav -c "$1"; }

echo "== 1. Auth settings (public endpoint)"
c "https://$H/auth/v1/settings" -H "apikey: $ANON"; echo
echo "== 2. Auth configuration, non-secret keys only"
grep -hE '^GOTRUE_(DISABLE_SIGNUP|PASSWORD_|RATE_LIMIT|MAILER_AUTOCONFIRM|JWT_EXP|URI_ALLOW_LIST|SITE_URL|SECURITY_|EXTERNAL_EMAIL|SMTP_HOST|SMTP_PORT|LOG_LEVEL)' \
  /etc/uav-backend/auth.env /etc/uav-backend/smtp.env 2>/dev/null | sed 's/^\(GOTRUE_SMTP_HOST=\).\+/\1(set)/'
echo "auth version: $(/opt/uav-backend/auth/auth version 2>/dev/null || cat /opt/uav-backend/auth/VERSION 2>/dev/null)"
echo "== 3. Which client address Auth sees (last 300 log lines)"
journalctl -u uav-auth --no-pager -n 300 -o cat 2>/dev/null | grep -o '"remote_addr":"[^"]*"' | sed 's/:[0-9]*"$/"/' | sort | uniq -c | sort -rn | head -5
journalctl -u uav-auth --no-pager -n 300 -o cat 2>/dev/null | grep -ci 'rate limit' | sed 's/^/rate-limit lines: /'

echo "== 4. What the anon key can reach"
echo "-- through the API (OpenAPI paths listed for anon):"
c "https://$H/rest/v1/" -H "apikey: $ANON" -H "Authorization: Bearer $ANON" | python3 -c 'import json,sys
try: d=json.load(sys.stdin); print(" ".join(sorted(d.get("paths",{}))) or "(none)")
except Exception as e: print("not JSON:", e)'
echo "-- in the database (public schema):"
echo "tables/views anon may use: $(sql "select coalesce(string_agg(distinct table_name||':'||privilege_type, ' '),'(none)') from information_schema.role_table_grants where grantee in ('anon','PUBLIC') and table_schema='public'")"
echo "functions anon may execute: $(sql "select coalesce(string_agg(p.oid::regprocedure::text, ' '),'(none)') from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and has_function_privilege('anon', p.oid, 'execute')")"
echo "functions authenticated may execute: $(sql "select coalesce(string_agg(p.proname, ' ' order by p.proname),'(none)') from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and has_function_privilege('authenticated', p.oid, 'execute')")"
echo "tables without row level security: $(sql "select coalesce(string_agg(relname, ' '),'(none)') from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind='r' and not c.relrowsecurity")"
echo "schemas exposed by PostgREST: $(grep -h '^db-schemas' /etc/uav-backend/postgrest.conf)"
for t in profiles progress user_notes feedback exams exam_questions role_audit; do
  printf '  anon GET /rest/v1/%-15s %s\n' "$t" "$(c -o /dev/null -w '%{http_code} ' "https://$H/rest/v1/$t?select=*&limit=1" -H "apikey: $ANON" -H "Authorization: Bearer $ANON"; c "https://$H/rest/v1/$t?select=*&limit=1" -H "apikey: $ANON" -H "Authorization: Bearer $ANON" | head -c 80)"
done

echo "== 5. CORS"
for o in https://$H https://evil.example; do
  echo "origin $o: $(c -o /dev/null -D - -X OPTIONS -H "Origin: $o" -H 'Access-Control-Request-Method: POST' https://$H/auth/v1/token | grep -i '^access-control-allow-origin' | tr -d '\r')"
done
echo "== 6. Response headers"
for u in / /pages/account.html /auth/v1/health /rest/v1/; do
  echo "-- $u"; c -o /dev/null -D - "https://$H$u" -H "apikey: $ANON" | grep -iE '^(strict-transport|content-security|x-frame|x-content-type|referrer-policy|permissions-policy|server|cache-control|access-control-allow-origin)' | tr -d '\r'
done
echo "== 7. Ports listening on all interfaces (should be only ssh, http, https)"
ss -Hltn | awk '{print $4}' | grep -vE '^(127\.|\[::1\])' | sort -u | tr '\n' ' '; echo
echo "== done"
