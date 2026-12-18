#!/bin/bash
# Regenerates the prompt templates and dataset.json from the code under apps/src, and checks both
# renderers against production: mustache.js (the live tutor) and pystache (Phoenix).
# Needs apps/node_modules (run `yarn` in apps/) and the demo's virtualenv (run demo.sh start once).
set -euo pipefail
cd "$(dirname "$0")/.."
REPO=$(cd .. && pwd)
mkdir -p work prompts
"$REPO/apps/node_modules/.bin/esbuild" tools/build.ts --bundle --platform=node --format=cjs --log-level=warning \
  --alias:@cdo/apps/aiTutor/phoenix/phoenixPromptClient="$PWD/tools/phoenix_client_stub.ts" \
  --alias:@cdo/apps="$REPO/apps/src" --alias:@codebridge="$REPO/apps/src/codebridge" \
  --loader:.md=text --outfile=work/build.cjs
NODE_PATH="$REPO/apps/node_modules" node work/build.cjs "$REPO" "$PWD"
work/venv/bin/python tools/check_parity.py
