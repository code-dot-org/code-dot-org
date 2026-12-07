#!/bin/bash
# devcontainer.json's postStartCommand: SETUP.md's `rake build` with the
# slow legs off. It fails rather than handing over a half-migrated schema.
set -euo pipefail
cd "$(dirname "$0")/.."

export CDO_SKIP_SEED=true CDO_BUILD_APPS=false CDO_BUILD_STUDIO=false

if [ "${DEVCONTAINER_MODE:-}" = adhoc ]; then
  # Adhoc mode serves the apps and studio packages staging built for this
  # tree. A branch that changed either has no package, and builds both here.
  export CDO_USE_MY_APPS=false CDO_USE_MY_STUDIO=false
  if ! bundle exec rake package:apps:update package:studio:update; then
    export CDO_USE_MY_APPS=true CDO_USE_MY_STUDIO=true CDO_BUILD_APPS=true CDO_BUILD_STUDIO=true
  fi
fi

bundle exec rake build

if [ "${DEVCONTAINER_MODE:-}" = adhoc ]; then
  # Detached, so the hook returns. The log is in /tmp.
  # Codespaces hangs up the hook's terminal before setsid has run.
  trap '' HUP
  setsid nohup bin/dashboard-server > /tmp/dashboard-server.log 2>&1 &
fi
