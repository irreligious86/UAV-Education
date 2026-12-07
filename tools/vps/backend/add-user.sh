#!/usr/bin/env bash
# Adding a user from the server side (docs/MULTIUSER-PLAN.md §16).
#
# The browser cannot create an account: Auth owns auth.users and the admin API needs the service_role key, which
# stays in /etc/uav-backend. This script does that half. It writes the same invite row the admin page writes, so
# the sign-up trigger sets the username, the role and the group, and then creates the account:
#
#   --invite    (default) Auth e-mails an invitation link; the student clicks it and sets his own password.
#               Needs working SMTP (tools/vps/backend/set-smtp.sh).
#   --password  the account is created with a password typed here, e-mail already confirmed. For a student who
#               cannot receive mail. Hand the password over in person and have him change it in «Кабинет».
#   --row-only  write the invite row and create nothing: the student registers himself on pages/account.html.
#
# Run on the VPS:
#   curl -sL https://raw.githubusercontent.com/irreligious86/UAV-Education/main/tools/vps/backend/add-user.sh \
#     -o /tmp/add-user.sh && sudo bash /tmp/add-user.sh
set -euo pipefail
umask 022
ETC=/etc/uav-backend
B=/opt/uav-backend
MODE=invite
EMAIL=""; USERNAME=""; ROLE=student; COHORT=""; NOTE=""
die() { echo "STOP: $*"; exit 1; }
[ "$(id -u)" -eq 0 ] || die "run with sudo"
[ -f $ETC/secrets.env ] || die "backend not installed: run install-backend.sh first"
. $ETC/secrets.env
psql_uav() { sudo -u postgres psql -X -q -v ON_ERROR_STOP=1 -d uav "$@"; }

while [ $# -gt 0 ]; do
  case "$1" in
    --invite|--password|--row-only) MODE=${1#--} ;;
    --email) EMAIL=$2; shift ;;
    --username) USERNAME=$2; shift ;;
    --role) ROLE=$2; shift ;;
    --cohort) COHORT=$2; shift ;;
    --note) NOTE=$2; shift ;;
    -h|--help) sed -n '2,20p' "$0"; exit 0 ;;
    *) die "unknown option $1" ;;
  esac
  shift
done

[ -n "$EMAIL" ] || read -r -p "Student's email: " EMAIL
EMAIL=$(printf '%s' "$EMAIL" | tr '[:upper:]' '[:lower:]' | tr -d '[:space:]')
[[ "$EMAIL" == *@*.* ]] || die "that is not an email address"
if [ -z "$USERNAME" ] && [ -t 0 ]; then
  read -r -p "Username, 3-32 of a-z 0-9 _ (empty: the student picks it himself): " USERNAME
fi
USERNAME=$(printf '%s' "$USERNAME" | tr '[:upper:]' '[:lower:]' | tr -d '[:space:]')
[ -z "$USERNAME" ] || [[ "$USERNAME" =~ ^[a-z0-9_]{3,32}$ ]] || die "username must be 3-32 characters: a-z, 0-9, _"
[ "$ROLE" = student ] || [ "$ROLE" = admin ] || die "role must be student or admin"
# an account created here is created before the student types anything, so the name has to be known now; only
# --row-only can leave it to him, because there he fills in the sign-up form himself
[ -n "$USERNAME" ] || [ "$MODE" = row-only ] || die "a username is needed for --invite and --password (or use --row-only)"
[ "$MODE" != invite ] || grep -q '^GOTRUE_SMTP_HOST=.\+' $ETC/smtp.env 2>/dev/null \
  || die "no SMTP: run set-smtp.sh, or use --password / --row-only"
curl -fsS http://127.0.0.1:9999/health >/dev/null || die "Auth is not running"

echo "== 1/3 the roster row"
[ -z "$COHORT" ] || psql_uav -tA -c "select 1 from public.cohorts where id = '$COHORT'" | grep -q 1 \
  || die "no group with id $COHORT (the admin page lists them)"
psql_uav -v em="$EMAIL" -v un="${USERNAME:-}" -v ro="$ROLE" -v co="${COHORT:-}" -v nt="${NOTE:-}" <<'SQL' \
  || die "the database refused the row (message above)"
insert into public.invites (email, username, role, cohort_id, note, created_by)
values (:'em', nullif(:'un', ''), :'ro'::public.app_role, nullif(:'co', '')::uuid, nullif(:'nt', ''),
        (select id from public.profiles where role = 'superadmin'))
on conflict (email) do update
  set username = excluded.username, role = excluded.role, cohort_id = excluded.cohort_id, note = excluded.note;
SQL
psql_uav -tA -c "select 'row: ' || email || ', username: ' || coalesce(username, '(the student picks it)') ||
                        ', role: ' || role || ', group: ' || coalesce((select name from public.cohorts c where c.id = i.cohort_id), '-')
                 from public.invites i where email = '$EMAIL'"

if [ "$MODE" = row-only ]; then
  echo "== 2/3 no account created (--row-only): the student registers himself at /pages/account.html"
  echo "== 3/3 done"
  exit 0
fi

echo "== 2/3 the account"
SERVICE_KEY=$(python3 $B/bin/jwt.py "$JWT_SECRET" service_role 300)
if [ "$MODE" = password ]; then
  while :; do
    read -r -s -p "Temporary password (min 10, nothing will show): " PW; echo
    read -r -s -p "Same password again: " PW2; echo
    [ "$PW" = "$PW2" ] && [ ${#PW} -ge 10 ] && break
    echo "passwords differ or shorter than 10; try again"
  done
  unset PW2
fi
EMAIL="$EMAIL" USERNAME="$USERNAME" MODE="$MODE" PW="${PW:-}" SERVICE_KEY="$SERVICE_KEY" python3 - <<'P' || die "the account was not created (message above)"
import json, os, urllib.request, urllib.error
mode, email, user = os.environ["MODE"], os.environ["EMAIL"], os.environ["USERNAME"]
meta = {"username": user} if user else {}
if mode == "password":
    url, body = "http://127.0.0.1:9999/admin/users", {"email": email, "password": os.environ["PW"],
                                                      "email_confirm": True, "user_metadata": meta}
else:
    url, body = "http://127.0.0.1:9999/invite", {"email": email, "data": meta}
req = urllib.request.Request(url, json.dumps(body).encode(), method="POST",
      headers={"Content-Type": "application/json", "Authorization": "Bearer " + os.environ["SERVICE_KEY"]})
try:
    u = json.load(urllib.request.urlopen(req, timeout=20))
    print("account created:", u.get("email"), "| confirmed:", bool(u.get("email_confirmed_at")),
          "| invited:", bool(u.get("invited_at")))
except urllib.error.HTTPError as e:
    print("Auth answered", e.code, e.read().decode()[:300]); raise SystemExit(1)
P
unset SERVICE_KEY PW

echo "== 3/3 what the database made of it"
psql_uav -tA -c "select 'profile: ' || p.username || ', role: ' || p.role ||
                        ', groups: ' || coalesce((select string_agg(c.name, ', ') from public.cohort_members m
                                                  join public.cohorts c on c.id = m.cohort_id where m.user_id = p.id), '-') ||
                        ', confirmed: ' || coalesce(p.confirmed_at::text, 'no')
                 from public.profiles p where lower(p.email) = '$EMAIL'"
case "$MODE" in
  invite)   echo "The student has a letter with a link; it signs him in and asks for a password." ;;
  password) echo "Hand the password over in person; he can change it in «Кабинет»." ;;
esac
