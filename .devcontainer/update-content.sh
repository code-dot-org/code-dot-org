#!/bin/bash
# devcontainer.json's updateContentCommand. A Codespaces prebuild caches the
# result, and a codespace made from one reruns it for commits the prebuild
# lacks.
set -euo pipefail
cd "$(dirname "$0")/.."

# Codespaces clones without Git LFS, which leaves pointer files.
git lfs pull

cd apps
yarn install
cd ../frontend
yarn install
# The dev servers build these packages at start; this fills Turborepo's cache.
yarn turbo build --filter='@code-dot-org/studio^...'
cd ../apps
./script/frontend-dependencies.sh
