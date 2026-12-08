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
  read -r -p "Username, 3-32: letters (Latin or Cyrillic), digits, space _ - . ' inside (empty: the student picks it): " USERNAME
fi
USERNAME=$(printf '%s' "$USERNAME" | sed -e 's/^[[:space:]]*//' -e 's/[[:space:]]*$//')   # the case is kept (0016)
# the rule itself lives in the database (public.valid_username), which the insert below enforces
[ "$ROLE" = student ] || [ "$ROLE" = admin ] || die "role must be student or admin"
# an account created here is created before the student types anything, so the name has to be known now; only
# --row-only can leave it to him, because there he fills in the sign-up form himself
[ -n "$USERNAME" ] || [ "$MODE" = row-only ] || die "a username is needed for --invite and --password (or use --row-only)"
[ "$MODE" != invite ] || grep -q '^GOTRUE_SMTP_HOST=.\+' $ETC/smtp.env 2>/dev/null \
  || die "no SMTP: run set-smtp.sh, or use --password / --row-only"
curl -fsS http://127.0.0.1:9999/health >/dev/null || die "Auth is not running"

echo "== 1/3 the roster row"
# every value goes through psql's own -v / :'name' quoting: these strings come from a command line somebody may have
# been handed, and psql_uav is the database superuser with the rules off
if [ -n "$COHORT" ]; then
  COHORT_ID=$(psql_uav -tA -v co="$COHORT" -c "select id from public.cohorts
                where id::text = :'co' or lower(btrim(name)) = lower(btrim(:'co')) limit 1")
  [ -n "$COHORT_ID" ] || die "no group called $COHORT (the admin page lists the groups by name)"
else
  COHORT_ID=""
fi
# a second run with fewer flags must not wipe what the superadmin filled in from the admin page
psql_uav -v em="$EMAIL" -v un="${USERNAME:-}" -v ro="$ROLE" -v co="${COHORT_ID:-}" -v nt="${NOTE:-}" <<'SQL' \
  || die "the database refused the row (message above; «already has an account» means this student is already here)"
insert into public.invites (email, username, role, cohort_id, note, created_by)
values (:'em', nullif(:'un', ''), :'ro'::public.app_role, nullif(:'co', '')::uuid, nullif(:'nt', ''),
        (select id from public.profiles where role = 'superadmin'))
on conflict (email) do update
  set username  = coalesce(excluded.username, public.invites.username),
      role      = excluded.role,
      cohort_id = coalesce(excluded.cohort_id, public.invites.cohort_id),
      note      = coalesce(excluded.note, public.invites.note);
SQL
psql_uav -tA -v em="$EMAIL" -c "select 'row: ' || email || ', username: ' || coalesce(username, '(the student picks it)') ||
                        ', role: ' || role || ', group: ' || coalesce((select name from public.cohorts c where c.id = i.cohort_id), '-')
                 from public.invites i where email = :'em'"

if [ "$MODE" = row-only ]; then
  echo "== 2/3 no account created (--row-only): the student registers himself at /pages/account.html"
  echo "== 3/3 done"
  exit 0
fi

echo "== 2/3 the account"
if grep -q 'JWT_SECRET' $B/bin/jwt.py; then        # the installed jwt.py may predate the «-» form
  SERVICE_KEY=$(JWT_SECRET="$JWT_SECRET" python3 $B/bin/jwt.py - service_role 300)
else
  SERVICE_KEY=$(python3 $B/bin/jwt.py "$JWT_SECRET" service_role 300)   # older copy: the key is in ps for a moment
fi
if [ "$MODE" = password ]; then
  while :; do
    read -r -s -p "Temporary password (min 10, nothing will show): " PW; echo
    read -r -s -p "Same password again: " PW2; echo
    [ "$PW" = "$PW2" ] && [ ${#PW} -ge 10 ] && break
    echo "passwords differ or shorter than 10; try again"
  done
  unset PW2
fi
EMAIL="$EMAIL" USERNAME="$USERNAME" MODE="$MODE" PW="${PW:-}" SERVICE_KEY="$SERVICE_KEY" \
  SITE="${SITE_URL:-https://learn.voron-cloud.uk}" python3 - <<'P' || die "the account was not created (message above)"
import json, os, urllib.request, urllib.error
mode, email, user = os.environ["MODE"], os.environ["EMAIL"], os.environ["USERNAME"]
meta = {"username": user} if user else {}
if mode == "password":
    url, body = "http://127.0.0.1:9999/admin/users", {"email": email, "password": os.environ["PW"],
                                                      "email_confirm": True, "user_metadata": meta}
else:
    # without redirect_to the link lands on GOTRUE_SITE_URL, which is the home page: account-page.js is not there,
    # so nothing would ask the student for a password (independent check, 7 December)
    url, body = "http://127.0.0.1:9999/invite", {"email": email, "data": meta,
                                                 "redirect_to": os.environ["SITE"] + "/pages/account.html"}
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
psql_uav -tA -v em="$EMAIL" -c "select 'profile: ' || p.username || ', role: ' || p.role ||
                        ', groups: ' || coalesce((select string_agg(c.name, ', ') from public.cohort_members m
                                                  join public.cohorts c on c.id = m.cohort_id where m.user_id = p.id), '-') ||
                        ', confirmed: ' || coalesce(p.confirmed_at::text, 'no')
                 from public.profiles p where lower(btrim(p.email)) = :'em'"
case "$MODE" in
  invite)   echo "The student has a letter with a link; it signs him in and asks for a password." ;;
  password) echo "Hand the password over in person; he can change it in «Кабинет»." ;;
esac
