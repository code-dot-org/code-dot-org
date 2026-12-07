#!/bin/bash
# devcontainer.json's updateContentCommand. A Codespaces prebuild caches the
# result, and a codespace made from one reruns it for commits the prebuild
# lacks.
set -euo pipefail
cd "$(dirname "$0")/.."

# Codespaces clones without Git LFS, which leaves pointer files.
git lfs pull
# The pull leaves the index stale. Until a git status rewrites it, each one
# pushes every LFS file through the filter again, and Turborepo runs several.
git status > /dev/null

# A codespace made from a prebuild gets new inodes and change times, which
# makes the index stale again. Git then compares only size and modified time.
if [ "${CODESPACES:-}" ]; then
  git config core.checkStat minimal
fi

# Installs the Yarn dependencies and builds apps and studio. Adhoc mode
# serves the result, and the dev servers start from its caches.
bundle exec rake build:apps build:studio
