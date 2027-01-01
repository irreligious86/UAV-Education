#!/usr/bin/env bash
# Ports 80 and 443 of the VPS answer only Cloudflare, over IPv4 and IPv6 (docs/DEPLOY-VPS.md, "Only Cloudflare").
# Run on the VPS:  sudo bash /opt/uav-education/site/tools/vps/cloudflare-only.sh check|trial|keep|status|off
#   check   verify everything, change nothing
#   trial   switch it on for 10 minutes, then it switches itself off
#   keep    after a good trial: leave it on, also after a reboot
#   status  on or off, and which addresses were turned away
#   off     remove everything this script made
# Everything lives in one nftables table of its own. Other firewall rules (SSH) and Koss files are not touched;
# Koss shares ports 80 and 443, so it too is then reached through Cloudflare only.
set -euo pipefail
T=uav_cloudflare_only
RULES=/etc/uav-cloudflare-only.nft
UNIT=uav-cloudflare-only
ROLLBACK=$UNIT-rollback
HERE=$(cd "$(dirname "$0")" && pwd)

[ "$(id -u)" -eq 0 ] || { echo "run with sudo"; exit 1; }
command -v nft >/dev/null || { echo "nft is missing: apt-get install nftables"; exit 1; }

is_on() { nft list table inet $T >/dev/null 2>&1; }
# the ranges have one home, the @cloudflare line of learn.caddy
ranges() { sed -n 's/^[[:space:]]*@cloudflare remote_ip //p' "$HERE/learn.caddy" | tr ' ' '\n' | sort; }
join() { paste -sd, -; }

rules() {
  # the first two lines make a reload replace the table in one step
  cat <<N
table inet $T {}
delete table inet $T
table inet $T {
  set cf4 { type ipv4_addr; flags interval; elements = { $(ranges | grep -v : | join) } }
  set cf6 { type ipv6_addr; flags interval; elements = { $(ranges | grep : | join) } }
  set away4 { type ipv4_addr; size 1000; flags dynamic,timeout; timeout 1d; }
  set away6 { type ipv6_addr; size 1000; flags dynamic,timeout; timeout 1d; }
  chain input {
    type filter hook input priority -10; policy accept;
    iifname "lo" accept
    meta l4proto != { tcp, udp } accept
    th dport != { 80, 443 } accept
    ip saddr @cf4 accept
    ip6 saddr @cf6 accept
    meta nfproto ipv4 update @away4 { ip saddr }
    meta nfproto ipv6 update @away6 { ip6 saddr }
    counter drop
  }
}
N
}

check() {
  local live
  live=$({ curl -fsS -m 15 https://www.cloudflare.com/ips-v4 && echo && curl -fsS -m 15 https://www.cloudflare.com/ips-v6; } | sed '/^$/d' | sort) \
    || { echo "could not read Cloudflare's own list of addresses, nothing changed"; exit 1; }
  if [ "$live" != "$(ranges)" ]; then
    echo "Cloudflare's addresses differ from learn.caddy, update it first. Nothing changed:"
    diff <(ranges) <(echo "$live") || true
    exit 1
  fi
  rules | nft -c -f -
  echo "ok: $(ranges | wc -l) Cloudflare ranges are current, the rules are valid"
}

# both sites as a visitor sees them, through Cloudflare
sites() {
  local u
  for u in https://learn.voron-cloud.uk/ https://koss.voron-cloud.uk/health; do
    echo "$u $(curl -s -o /dev/null -m 15 -w '%{http_code}' "$u" || true)"
  done
}
disarm() { systemctl stop $ROLLBACK.timer 2>/dev/null || true; systemctl reset-failed $ROLLBACK.service 2>/dev/null || true; }
remove() { if is_on; then nft delete table inet $T; fi; }

case "${1:-}" in
check) check ;;
trial)
  ! systemctl is-active -q $UNIT.service || { echo "already kept on; run off first"; exit 1; }
  check
  before=$(sites)
  disarm
  systemd-run --quiet --unit=$ROLLBACK --on-active=10min --timer-property=AccuracySec=1s "$(command -v nft)" delete table inet $T \
    || { remove; echo "could not arm the switch-off, so nothing is on"; exit 1; }
  rules | nft -f - || { remove; disarm; exit 1; }
  after=$(sites)
  echo "$after"
  if [ "$before" != "$after" ]; then
    remove; disarm
    printf 'the sites answered differently before, switched off again:\n%s\n' "$before"; exit 1
  fi
  echo "on for 10 minutes, then off by itself. Open both sites, look at Koss trackers, then: keep or off"
  ;;
keep)
  is_on || { echo "not on: run trial first"; exit 1; }
  rules > "$RULES"
  nft -c -f "$RULES"
  cat > /etc/systemd/system/$UNIT.service <<U
[Unit]
Description=Ports 80 and 443 answer only Cloudflare (UAV-Education tools/vps/cloudflare-only.sh)
After=nftables.service netfilter-persistent.service
[Service]
Type=oneshot
RemainAfterExit=yes
ExecStart=$(command -v nft) -f $RULES
[Install]
WantedBy=multi-user.target
U
  systemctl daemon-reload
  # the switch-off stays armed until everything is saved: a failure or a lost connection before that undoes itself
  systemctl enable -q $UNIT.service
  disarm
  systemctl restart $UNIT.service   # loads the rules again, in case the trial ran out just now
  echo "kept on, also after a reboot"
  ;;
status)
  is_on || { echo "off"; exit 0; }
  if systemctl is-active -q $UNIT.service; then echo "on, kept"; else echo "on, trial"; fi
  echo "turned away in the last day:"
  nft list set inet $T away4 | sed -n '/elements/,/}/p'
  nft list set inet $T away6 | sed -n '/elements/,/}/p'
  ;;
off)
  remove
  disarm
  if [ -e /etc/systemd/system/$UNIT.service ]; then
    systemctl disable -q --now $UNIT.service
    rm -f /etc/systemd/system/$UNIT.service
    systemctl daemon-reload
  fi
  rm -f "$RULES"
  echo "off"
  ;;
*) sed -n '3,8p' "$0"; exit 1 ;;
esac
