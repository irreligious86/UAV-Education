#!/usr/bin/env bash
# tools/vps/cloudflare-only.sh against real nftables in throwaway network namespaces. Needs root, nft, ip, python3:
#   sudo bash tests/vps/cloudflare-only.test.sh
# systemd and the internet are stubs: systemd-run and systemctl log their calls and do the least, curl answers from files.
set -uo pipefail
SCRIPT=$(cd "$(dirname "$0")/../.." && pwd)/tools/vps/cloudflare-only.sh
if [ "${1:-}" != inside ]; then exec unshare -n -m bash "$0" inside; fi
W=$(mktemp -d); PIDS=()
trap 'kill "${PIDS[@]}" 2>/dev/null; umount /etc "$W/up"; rm -rf "$W"' EXIT
# /etc of this mount namespace only: nothing the script writes reaches the machine
mkdir -p "$W/up" "$W/work" "$W/bin"; mount -t tmpfs t "$W/up"; mkdir "$W/up/u" "$W/up/w"
mount -t overlay o -o "lowerdir=/etc,upperdir=$W/up/u,workdir=$W/up/w" /etc || exit 1
mkdir -p /etc/systemd/system
cat > "$W/bin/systemctl" <<C
#!/bin/sh
echo "systemctl \$*" >> $W/calls
case "\$1" in
  is-active) test -e $W/active ;; enable) test ! -e $W/broken ;;
  restart) touch $W/active; sh -c "\$(sed -n 's/^ExecStart=//p' /etc/systemd/system/uav-cloudflare-only.service)" ;;
  disable) rm -f $W/active ;;
esac
C
cat > "$W/bin/systemd-run" <<C
#!/bin/sh
echo "systemd-run \$*" >> $W/calls
test ! -e $W/broken
C
cat > "$W/bin/curl" <<C
#!/bin/sh
case "\$*" in
  *ips-v4*) cat $W/v4 ;; *ips-v6*) cat $W/v6 ;;
  *) if nft list table inet uav_cloudflare_only >/dev/null 2>&1; then cat $W/site-on; else echo 200; fi ;;
esac
C
chmod +x "$W/bin/"*; export PATH="$W/bin:$PATH"
list=$(sed -n 's/^[[:space:]]*@cloudflare remote_ip //p' "$(dirname "$SCRIPT")/learn.caddy" | tr ' ' '\n')
echo "$list" | grep -v : > "$W/v4"; echo "$list" | grep : > "$W/v6"; echo 200 > "$W/site-on"

V6=; [ -e /proc/net/if_inet6 ] && V6=1 || echo "skip: no IPv6 in this kernel, only IPv4 is tried"
# client --- server, the client has Cloudflare's and a stranger's addresses
ip link set lo up
unshare -n sleep 60 & PIDS+=($!); C=$!; sleep 0.3
ip link add s0 type veth peer name c0 netns $C
in_c() { nsenter -t $C -n "$@"; }
ip addr add 203.0.113.1/24 dev s0; ip link set s0 up
in_c ip addr add 203.0.113.9/24 dev c0; in_c ip link set c0 up
in_c ip addr add 104.16.0.5/32 dev c0; ip route add 104.16.0.5/32 dev s0
if [ $V6 ]; then
  ip -6 addr add 2001:db8::1/64 dev s0 nodad; in_c ip -6 addr add 2001:db8::9/64 dev c0 nodad
  in_c ip -6 addr add 2606:4700::5/128 dev c0 nodad; ip -6 route add 2606:4700::5/128 dev s0
fi
# a neighbour's rule, standing for the SSH whitelist: port 22 only from .9
nft -f - <<N
table ip filter {
  chain INPUT {
    type filter hook input priority 0; policy accept;
    tcp dport 22 ip saddr != 203.0.113.9 drop
  }
}
N
nft list table ip filter > "$W/ssh-before"
for p in 22 80 443; do python3 -c "
import socket
s=socket.create_server(('::',$p),family=socket.AF_INET6,dualstack_ipv6=True) if '$V6' else socket.create_server(('',$p))
while 1: s.accept()[0].close()" & PIDS+=($!); done
sleep 0.7

fails=0
ok() { if [ "$2" = "$3" ]; then echo "ok   $1"; else echo "FAIL $1: got '$2', want '$3'"; fails=$((fails+1)); fi; }
reach() { in_c python3 -c "
import socket,sys
try: socket.create_connection((sys.argv[2],int(sys.argv[3])),0.5,(sys.argv[1],0)); print('open')
except OSError: print('closed')" "$1" "$2" "$3"; }
S4=203.0.113.1; S6=2001:db8::1; CF4=104.16.0.5; CF6=2606:4700::5; X4=203.0.113.9; X6=2001:db8::9
run() { bash "$SCRIPT" "$1" > "$W/out" 2>&1; echo $?; }

ok "check passes" "$(run check)" 0
ok "check changes nothing" "$(nft list tables | tr '\n' ' ')" "table ip filter "
ok "keep before a trial is refused" "$(run keep)" 1
echo 203.0.113.0/24 >> "$W/v4"
ok "a new Cloudflare range stops the trial" "$(run trial) $(nft list tables | wc -l)" "1 1"
sed -i '$d' "$W/v4"
echo 522 > "$W/site-on"
ok "sites broken by the rules: off at once" "$(run trial) $(nft list tables | wc -l)" "1 1"
echo 200 > "$W/site-on"; touch "$W/broken"
ok "no switch-off, no trial" "$(run trial) $(nft list tables | wc -l)" "1 1"
rm "$W/broken"; : > "$W/calls"

ok "trial" "$(run trial)" 0
ok "the switch-off is armed before the rules" "$(grep -c 'systemd-run .*--on-active=10min .*nft delete table inet uav_cloudflare_only' "$W/calls")" 1
for p in 80 443; do
  ok "Cloudflare v4 :$p" "$(reach $CF4 $S4 $p)" open
  ok "stranger v4 :$p" "$(reach $X4 $S4 $p)" closed
  [ $V6 ] || continue
  ok "Cloudflare v6 :$p" "$(reach $CF6 $S6 $p)" open
  ok "stranger v6 :$p" "$(reach $X6 $S6 $p)" closed
done
ok "the machine itself" "$(python3 -c "import socket; socket.create_connection(('127.0.0.1',443),1); print('open')")" open
ok "SSH from home still works" "$(reach $X4 $S4 22)" open
ok "SSH from elsewhere is still shut" "$(reach $CF4 $S4 22)" closed
run status >/dev/null; ok "status names who was turned away" "$(grep -c -e $X4 -e $X6 "$W/out")" $((1 + ${V6:-0}))
touch "$W/broken"; : > "$W/calls"
ok "a keep that fails leaves the switch-off armed" "$(run keep) $(grep -c 'stop .*rollback' "$W/calls")" "1 0"
rm "$W/broken"; nft delete table inet uav_cloudflare_only; run trial > /dev/null
ok "keep" "$(run keep)" 0
ok "a second trial over a kept rule is refused" "$(run trial)" 1
ok "the saved rules load at boot" "$(nft delete table inet uav_cloudflare_only; nft -f /etc/uav-cloudflare-only.nft && reach $X4 $S4 443)" closed
ok "off" "$(run off)" 0
ok "off: everything open again" "$(reach $X4 $S4 443)" open
ok "off: no files left" "$(ls /etc/uav-cloudflare-only.nft /etc/systemd/system/uav-cloudflare-only.service 2>/dev/null | wc -l)" 0
nft list table ip filter > "$W/ssh-after"
ok "the neighbour's rules are untouched" "$(cmp "$W/ssh-before" "$W/ssh-after" && echo same)" same
[ $fails -eq 0 ] && echo "all passed" || { echo "$fails failed"; cat "$W/out"; exit 1; }
