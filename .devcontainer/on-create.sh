#!/bin/bash
# devcontainer.json's onCreateCommand. It runs once per container.
set -euo pipefail
cd "$(dirname "$0")/.."

# A linked worktree has no .git directory to install the hooks into.
if [ -d .git ]; then
  bundle exec rake install:hooks
fi
