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

cd apps
yarn install
cd ../frontend
yarn install
# The dev servers repeat these builds at start; this fills their caches.
yarn turbo build --filter='@code-dot-org/studio^...'
cd ../apps
DEV=1 yarn grunt prebuild

cd ..
# Adhoc mode serves these packages. A tree staging has not built has none.
CDO_USE_MY_APPS=false CDO_USE_MY_STUDIO=false bundle exec rake package:apps:update package:studio:update || true
