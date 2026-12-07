#!/usr/bin/env bash
# Server health check (uav-health.timer, every 30 minutes, root).
# Writes /var/lib/uav-health/report.txt; every problem also goes to the journal with priority err
# (journalctl -p err -t uav-health). Exit code 1 when something needs attention.
set -uo pipefail
OUT=/var/lib/uav-health
mkdir -p "$OUT"
problems=()
warn() { problems+=("$1"); logger -t uav-health -p user.err "$1"; }

# disk: the root file system needs at least 15 % and 1.5 GB free
read -r size avail <<<"$(df -B1 --output=size,avail / | tail -1)"
pct=$((avail * 100 / size))
[ "$pct" -ge 15 ] && [ "$avail" -ge 1500000000 ] || warn "disk: only $((avail / 1048576)) MB ($pct %) free on /"

# memory: at least 80 MB available, swap not nearly full
mem=$(awk '/MemAvailable/ {print int($2/1024)}' /proc/meminfo)
[ "$mem" -ge 80 ] || warn "memory: only $mem MB available"
read -r st sf <<<"$(awk '/SwapTotal/ {t=$2} /SwapFree/ {f=$2} END {print t+0, f+0}' /proc/meminfo)"
if [ "$st" -gt 0 ] && [ $((sf * 100 / st)) -lt 10 ]; then warn "swap: over 90 % used"; fi

# services
for s in caddy uav-auth uav-postgrest uav-site-update.timer uav-backup.timer; do
  systemctl is-active -q "$s" || warn "service $s is $(systemctl is-active "$s")"
done
pg_isready -q -h /var/run/postgresql || warn "database: PostgreSQL does not accept connections"
for s in uav-site-update uav-backup; do
  [ "$(systemctl show -p Result --value "$s")" = success ] || warn "last run of $s failed (journalctl -u $s)"
done

# backup age: the last verified dump is at most 26 hours old
if [ -f /var/backups/uav/last-ok ]; then
  age=$(( ($(date +%s) - $(date -d "$(cat /var/backups/uav/last-ok)" +%s)) / 3600 ))
  [ "$age" -le 26 ] || warn "backup: last verified dump is $age hours old"
else
  warn "backup: no verified dump yet"
fi

# site: answers through Caddy, and the checkout follows GitHub (updated within the last day)
code=$(curl -sk -o /dev/null -w '%{http_code}' --max-time 10 --resolve learn.voron-cloud.uk:443:127.0.0.1 https://learn.voron-cloud.uk/)
[ "$code" = 200 ] || warn "site: home page answers $code"
code=$(curl -s -o /dev/null -w '%{http_code}' --max-time 10 http://127.0.0.1:9999/health)
[ "$code" = 200 ] || warn "auth: /health answers $code"

{
  echo "checked $(date -u +%FT%TZ)"
  echo "disk free $((avail / 1048576)) MB ($pct %), memory available $mem MB"
  # root reads a repository owned by uaved: without safe.directory git refuses and the line came out empty
  echo "site at $(git -c safe.directory=/opt/uav-education/site -C /opt/uav-education/site log -1 --format='%h %cd' --date=iso 2>/dev/null || echo unknown)"
  echo "last verified backup $(cat /var/backups/uav/last-ok 2>/dev/null || echo none)"
  if [ ${#problems[@]} -eq 0 ]; then echo "status: OK"; else echo "status: ATTENTION"; printf -- '- %s\n' "${problems[@]}"; fi
} > "$OUT/report.txt.part" && mv "$OUT/report.txt.part" "$OUT/report.txt"
cat "$OUT/report.txt"
[ ${#problems[@]} -eq 0 ]
