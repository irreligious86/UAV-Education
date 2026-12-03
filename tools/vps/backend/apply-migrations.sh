#!/usr/bin/env bash
# Apply the course migrations (supabase/migrations/*.sql) that are not yet recorded in uav_meta.migrations.
# Each file runs in one transaction; the first failure stops everything. Run as root.
# Called after every site update (drop-in from tools/vps/install-upkeep.sh) and by refresh-web.sh.
# Silent when nothing is pending, unless run from a terminal.
set -euo pipefail
DIR="${1:-/opt/uav-education/site/supabase/migrations}"
run() { sudo -u postgres psql -X -q -v ON_ERROR_STOP=1 -d uav "$@"; }
applied=$(run -tA -c "select name from uav_meta.migrations")
n_new=0
for f in "$DIR"/*.sql; do
  n=$(basename "$f")
  if grep -qxF "$n" <<<"$applied"; then continue; fi
  echo "applying $n"
  run -f "$f"     # every migration file carries its own begin/commit
  run -c "insert into uav_meta.migrations (name) values ('$n')"
  n_new=$((n_new + 1))
done
[ $n_new -eq 0 ] || run -c "notify pgrst, 'reload schema'"
if [ $n_new -gt 0 ] || [ -t 1 ]; then
  echo "migrations: $(run -tA -c 'select count(*) from uav_meta.migrations') applied ($n_new new)"
fi
