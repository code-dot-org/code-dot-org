#!/bin/bash
# devcontainer.json's postStartCommand: SETUP.md's `rake build` with the
# slow legs off, then the dev servers. It fails rather than handing over a
# half-migrated schema.
set -euo pipefail
cd "$(dirname "$0")/.."

dashboard_server=(bin/dashboard-server)

# Codespaces serves the apps dev server over HTTPS at its own hostname.
if [ "${CODESPACES:-}" = true ]; then
  # bin/dashboard-server serves TLS itself under https_development, but
  # Codespaces ends TLS at its proxy.
  dashboard_server=(env --chdir=dashboard bin/rails server --binding 0.0.0.0)
  export CDO_OVERRIDE_DASHBOARD="$CODESPACE_NAME-9000.$GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN"
  export CDO_HTTPS_DEVELOPMENT=true
  # Quoted: a CDO_* value is parsed as YAML, where a bare https: is a mapping.
  export CDO_DEFAULT_SCHEME="'https:'"
fi

CDO_SKIP_SEED=true CDO_BUILD_APPS=false CDO_BUILD_STUDIO=false bundle exec rake build

# Detached, so the hook returns. The logs are in /tmp.
# Codespaces hangs up the hook's terminal before setsid has run.
trap '' HUP
setsid nohup "${dashboard_server[@]}" > /tmp/dashboard-server.log 2>&1 &
cd apps
setsid nohup yarn start --rspack > /tmp/apps-dev-server.log 2>&1 &
cd ../frontend
setsid nohup yarn dev > /tmp/frontend-dev-server.log 2>&1 &
