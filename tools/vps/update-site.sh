#!/usr/bin/env bash
# Pull the published site from GitHub. Runs as user uaved from uav-site-update.timer.
# Production gate (D2): deploy the `production` branch, which CI moves only to commits that passed
# content-ci (.github/workflows/promote.yml). Falls back to main while that branch does not exist yet.
set -euo pipefail
cd /opt/uav-education/site
BRANCH=production
git ls-remote --exit-code --heads origin "$BRANCH" >/dev/null 2>&1 || BRANCH=main
git fetch -q --depth 1 origin "$BRANCH"
if [ "$(git rev-parse HEAD)" != "$(git rev-parse FETCH_HEAD)" ]; then
  git reset -q --hard FETCH_HEAD
  git submodule -q update --init --depth 1
  git gc -q --auto
  echo "updated to $(git rev-parse --short HEAD) from $BRANCH"
fi
