#!/bin/bash
# devcontainer.json's postStartCommand: SETUP.md's `rake build` with the
# slow legs off. It fails rather than handing over a half-migrated schema.
set -euo pipefail
cd "$(dirname "$0")/.."

# Adhoc mode has no dev servers, so the build includes apps and studio.
build_frontend=false
[ "${DEVCONTAINER_MODE:-}" = adhoc ] && build_frontend=true

CDO_SKIP_SEED=true CDO_BUILD_APPS=$build_frontend CDO_BUILD_STUDIO=$build_frontend bundle exec rake build

if [ "$build_frontend" = true ]; then
  # Detached, so the hook returns. The log is in /tmp.
  # Codespaces hangs up the hook's terminal before setsid has run.
  trap '' HUP
  setsid nohup bin/dashboard-server > /tmp/dashboard-server.log 2>&1 &
fi
