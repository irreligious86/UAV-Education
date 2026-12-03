#!/usr/bin/env bash
# Server upkeep for learn.voron-cloud.uk (plan queue P4). Run once on the VPS:
#   curl -sL https://raw.githubusercontent.com/irreligious86/UAV-Education/main/tools/vps/install-upkeep.sh | sudo bash
#
# After this, nobody needs to type server commands for routine work:
#  1. database migrations: after every site update (every 10 minutes when main changed) the pending
#     files in supabase/migrations are applied (root-owned drop-in on uav-site-update.service);
#  2. backups: every night a pg_dump of the accounts database, kept 14 days, each one test-restored
#     into a scratch database and compared row by row count (uav-backup.timer);
#  3. health: every 30 minutes disk, memory, services, backup age and the site are checked; the report
#     is in /var/lib/uav-health/report.txt, problems also in `journalctl -p err -t uav-health`.
# Idempotent: running it again installs the current scripts. Koss is not touched.
set -euo pipefail
umask 022
RAW=https://raw.githubusercontent.com/irreligious86/UAV-Education/main/tools/vps
B=/opt/uav-backend/bin
die() { echo "STOP: $*"; exit 1; }
[ "$(id -u)" -eq 0 ] || die "run with sudo"
[ -d /opt/uav-education/site ] || die "site checkout missing: run install-site.sh first"
[ -d "$B" ] || die "accounts backend missing: run backend/install-backend.sh first"

echo "== scripts"
for f in backend/apply-migrations.sh upkeep/backup.sh upkeep/health.sh; do
  curl -fsSL "$RAW/$f" -o "$B/$(basename "$f").new"
  bash -n "$B/$(basename "$f").new" || die "$f does not parse"
  chown root:root "$B/$(basename "$f").new"; chmod 755 "$B/$(basename "$f").new"
  mv "$B/$(basename "$f").new" "$B/$(basename "$f")"
  echo "installed $B/$(basename "$f")"
done

echo "== migrations after every site update"
mkdir -p /etc/systemd/system/uav-site-update.service.d
cat > /etc/systemd/system/uav-site-update.service.d/migrate.conf <<'U'
# '+' runs this one command as root although the update itself runs as uaved (tools/vps/install-upkeep.sh)
[Service]
ExecStartPost=+/opt/uav-backend/bin/apply-migrations.sh /opt/uav-education/site/supabase/migrations
U

echo "== nightly backup"
cat > /etc/systemd/system/uav-backup.service <<'U'
[Unit]
Description=Back up and test-restore the UAV accounts database
After=postgresql.service
[Service]
Type=oneshot
ExecStart=/opt/uav-backend/bin/backup.sh
Nice=10
IOSchedulingClass=idle
MemoryMax=300M
TimeoutStartSec=30min
U
cat > /etc/systemd/system/uav-backup.timer <<'U'
[Unit]
Description=Nightly backup of the UAV accounts database
[Timer]
OnCalendar=*-*-* 01:40:00 UTC
RandomizedDelaySec=20min
Persistent=true
[Install]
WantedBy=timers.target
U

echo "== health check every 30 minutes"
cat > /etc/systemd/system/uav-health.service <<'U'
[Unit]
Description=UAV server health check (report in /var/lib/uav-health/report.txt)
[Service]
Type=oneshot
ExecStart=/opt/uav-backend/bin/health.sh
Nice=10
MemoryMax=100M
U
cat > /etc/systemd/system/uav-health.timer <<'U'
[Unit]
Description=UAV server health check every 30 minutes
[Timer]
OnBootSec=5min
OnUnitActiveSec=30min
[Install]
WantedBy=timers.target
U
systemctl daemon-reload
systemctl enable -q uav-backup.timer uav-health.timer
systemctl start uav-backup.timer uav-health.timer

echo "== pending migrations now"
$B/apply-migrations.sh /opt/uav-education/site/supabase/migrations
echo "== first backup and restore test"
systemctl start uav-backup.service && journalctl -u uav-backup --no-pager -n 4 -o cat \
  || { journalctl -u uav-backup --no-pager -n 20 -o cat; echo "BACKUP FAILED: send this output"; }
echo "== first health check"
systemctl start uav-health.service || true
cat /var/lib/uav-health/report.txt
echo
echo "== timers"
systemctl list-timers 'uav-*' --no-pager | sed '$d'
echo
grep -q "status: OK" /var/lib/uav-health/report.txt && echo "UPKEEP READY" || echo "UPKEEP INSTALLED, report above needs attention: send this output"
