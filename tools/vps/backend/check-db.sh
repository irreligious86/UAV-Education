#!/usr/bin/env bash
# Read-only look at the live database: the last migrations applied, the accounts (name, role, confirmed or not) and
# the username constraints. Changes nothing. Run on the VPS:
#   curl -sL https://raw.githubusercontent.com/irreligious86/UAV-Education/main/tools/vps/backend/check-db.sh | sudo bash
set -euo pipefail
[ "$(id -u)" -eq 0 ] || { echo "run with sudo"; exit 1; }
sudo -u postgres psql -X -d uav -v ON_ERROR_STOP=1 <<'SQL'
\echo == last migrations
select name, applied_at from uav_meta.migrations order by name desc limit 4;
\echo == accounts
select p.username, p.role, (u.email_confirmed_at is not null) as confirmed, u.created_at::date as created
  from public.profiles p join auth.users u on u.id = p.id order by u.created_at;
\echo == accounts without a profile (should be none)
select u.email, u.created_at::date from auth.users u left join public.profiles p on p.id = u.id where p.id is null;
\echo == username rules in force
select conname from pg_constraint where conname like '%username%' order by 1;
select indexname from pg_indexes where indexname like '%username%' order by 1;
SQL
