#!/bin/bash
# devcontainer.json's onCreateCommand. It runs once per container, and a
# Codespaces prebuild caches the result.
set -euo pipefail
cd "$(dirname "$0")/.."

# Temporary: a Codespace ran out of space in this hook.
disk_report() {
  df -h / /tmp /home/cdo/.yarn . || true
  df -i / /tmp /home/cdo/.yarn . || true
  mount | grep -E " (/|/tmp|/home/cdo/.yarn|/code-dot-org) " || true
}
disk_report
trap disk_report EXIT

cd apps
yarn install
cd ../frontend
yarn install
cd ..
# A linked worktree has no .git directory to install the hooks into.
if [ -d .git ]; then
  bundle exec rake install:hooks
fi
