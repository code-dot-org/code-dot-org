#!/bin/bash
# devcontainer.json's onCreateCommand. It runs once per container, and a
# Codespaces prebuild caches the result.
set -euo pipefail
cd "$(dirname "$0")/.."

# Codespaces clones without Git LFS, which leaves pointer files.
git lfs pull

cd apps
yarn install
cd ../frontend
yarn install
cd ..
# A linked worktree has no .git directory to install the hooks into.
if [ -d .git ]; then
  bundle exec rake install:hooks
fi
