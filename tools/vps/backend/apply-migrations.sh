#!/usr/bin/env bash
# Apply the course migrations (supabase/migrations/*.sql) that are not yet recorded in uav_meta.migrations.
# Each file runs in one transaction; the first failure stops everything. Run with sudo.
set -euo pipefail
DIR="${1:-/opt/uav-education/site/supabase/migrations}"
run() { sudo -u postgres psql -X -q -v ON_ERROR_STOP=1 -d uav "$@"; }
for f in "$DIR"/*.sql; do
  n=$(basename "$f")
  if [ -n "$(run -tA -c "select 1 from uav_meta.migrations where name = '$n'")" ]; then continue; fi
  echo "applying $n"
  run -f "$f"     # every migration file carries its own begin/commit
  run -c "insert into uav_meta.migrations (name) values ('$n')"
done
run -c "notify pgrst, 'reload schema'"
echo "migrations: $(run -tA -c 'select count(*) from uav_meta.migrations') applied"
