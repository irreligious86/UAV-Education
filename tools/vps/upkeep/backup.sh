#!/usr/bin/env bash
# Nightly backup of the accounts database (uav-backup.timer, root).
# Keeps 14 daily dumps in /var/backups/uav and proves each new dump restores: it is loaded into a
# scratch database, row counts of the main tables are compared, and the scratch database is dropped.
# The dumps sit on the same disk as the database: copy them elsewhere now and then (docs/DEPLOY-VPS.md).
set -euo pipefail
D=/var/backups/uav
KEEP_DAYS=14
TEST_DB=uav_restore_check
pg() { sudo -u postgres "$@"; }
install -d -m 700 -o postgres -g postgres "$D"
f="$D/uav-$(date -u +%Y%m%d-%H%M).dump"
pg pg_dump -Fc -d uav -f "$f.part"
mv "$f.part" "$f"
echo "dump $(basename "$f") $(du -h "$f" | cut -f1)"

pg dropdb --if-exists "$TEST_DB" 2>/dev/null
pg createdb "$TEST_DB"
trap 'pg dropdb --if-exists "$TEST_DB" 2>/dev/null' EXIT
# pg_restore may complain about objects the scratch copy cannot own; the row counts below decide
pg pg_restore --no-owner --no-privileges -d "$TEST_DB" "$f" 2> "$D/restore.log" \
  || echo "pg_restore reported $(grep -c 'error' "$D/restore.log") error line(s), see $D/restore.log"
q="select (select count(*) from auth.users)||' '||(select count(*) from public.profiles)||' '||(select count(*) from uav_meta.migrations)"
live=$(pg psql -X -tA -d uav -c "$q")
copy=$(pg psql -X -tA -d "$TEST_DB" -c "$q")
if [ "$live" != "$copy" ]; then
  echo "RESTORE CHECK FAILED: users profiles migrations live [$live] restored [$copy]"; exit 1
fi
echo "restore check ok: users profiles migrations [$copy]"
date -u +%FT%TZ > "$D/last-ok"

find "$D" -name 'uav-*.dump' -mtime +$KEEP_DAYS -delete
echo "kept $(find "$D" -name 'uav-*.dump' | wc -l) dumps, $(du -sh "$D" | cut -f1)"
