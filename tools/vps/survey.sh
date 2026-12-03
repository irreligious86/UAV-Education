#!/usr/bin/env bash
# Read-only server survey for docs/DEPLOY-VPS.md step 1. Changes nothing.
# Run on the VPS:  curl -s irreligious86.github.io/UAV-Education/tools/vps/survey.sh | bash
echo "== os"; . /etc/os-release; echo "$PRETTY_NAME"; uname -r; date
echo "== cpu/ram"; nproc; free -h; swapon --show
echo "== disk"; df -h / /opt 2>/dev/null
echo "== docker"; docker --version 2>&1; docker compose version 2>&1; docker ps --format '{{.Names}} {{.Image}} {{.Status}}' 2>&1
echo "== caddy"; caddy version 2>&1; systemctl is-active caddy; sed -n '1,80p' /etc/caddy/Caddyfile 2>&1
echo "== ports"; ss -ltn | awk 'NR==1 || /LISTEN/'
echo "== koss"; systemctl is-active koss-backend; ls /opt
echo "== me"; id; sudo -n true 2>&1 && echo "sudo: no password needed" || echo "sudo: needs password"
echo "== hostkey"; ssh-keygen -lf /etc/ssh/ssh_host_ed25519_key.pub
