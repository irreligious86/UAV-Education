#!/usr/bin/env bash
# Pull the published site from GitHub main. Runs as user uaved from uav-site-update.timer.
set -euo pipefail
cd /opt/uav-education/site
git fetch -q --depth 1 origin main
if [ "$(git rev-parse HEAD)" != "$(git rev-parse FETCH_HEAD)" ]; then
  git reset -q --hard FETCH_HEAD
  git submodule -q update --init --depth 1
  git gc -q --auto
  echo "updated to $(git rev-parse --short HEAD)"
fi
