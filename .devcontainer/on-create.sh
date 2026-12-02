#!/bin/bash
# devcontainer.json's onCreateCommand. It runs once per container, and a
# Codespaces prebuild caches the result.
set -euo pipefail
cd "$(dirname "$0")/.."

(cd apps && yarn install)
(cd frontend && yarn install)
bundle exec rake install:hooks
