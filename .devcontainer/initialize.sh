#!/bin/bash
# devcontainer.json's initializeCommand. It runs on the host, before the
# images are pulled.
set -euo pipefail

# A Codespaces host preloads about 18 GB of images that this stack does not
# use, on the disk that also holds the checkout and the volumes.
if [ "${CODESPACES:-}" = true ]; then
  docker image prune --all --force
fi
