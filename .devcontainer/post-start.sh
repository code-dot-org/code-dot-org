#!/bin/bash
# devcontainer.json's postStartCommand: SETUP.md's `rake build` with the
# slow legs off, then the dev servers. It fails rather than handing over a
# half-migrated schema.
set -euo pipefail
cd "$(dirname "$0")/.."

CDO_SKIP_SEED=true CDO_BUILD_APPS=false CDO_BUILD_STUDIO=false bundle exec rake build

# Detached, so the hook returns. The logs are in /tmp.
# Codespaces hangs up the hook's terminal before setsid has run.
trap '' HUP
setsid nohup bin/dashboard-server > /tmp/dashboard-server.log 2>&1 &
cd apps
setsid nohup yarn start --rspack > /tmp/apps-dev-server.log 2>&1 &
cd ../frontend
setsid nohup yarn dev > /tmp/frontend-dev-server.log 2>&1 &
