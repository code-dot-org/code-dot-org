#!/bin/bash
# Regenerates pythonlab_tutor_prompt.mustache from the prompt sources under apps/src, then checks
# it against production's generator for every Python Lab level's settings.
# Needs apps/node_modules (run `yarn` in apps/) and the demo's virtualenv (run demo.sh start once).
set -euo pipefail
cd "$(dirname "$0")/.."
REPO=$(cd .. && pwd)
ESBUILD=${ESBUILD:-$REPO/apps/node_modules/.bin/esbuild}
mkdir -p work
work/venv/bin/python tools/check_prompt.py collect "$REPO" work/level_settings.json
"$ESBUILD" tools/export_pythonlab_prompt.ts --bundle --platform=node --format=cjs --log-level=warning \
  --alias:@cdo/apps="$REPO/apps/src" --loader:.md=text --outfile=work/export_pythonlab_prompt.cjs
node work/export_pythonlab_prompt.cjs pythonlab_tutor_prompt.mustache work/level_settings.json work/expected_prompts.json
work/venv/bin/python tools/check_prompt.py compare work/level_settings.json work/expected_prompts.json
