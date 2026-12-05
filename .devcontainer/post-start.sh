#!/bin/bash
# devcontainer.json's postStartCommand: SETUP.md's `rake build` with the
# slow legs off, then the dev servers. It fails rather than handing over a
# half-migrated schema.
set -euo pipefail
cd "$(dirname "$0")/.."

dashboard_server=(bin/dashboard-server)
site_url=http://localhost:9000

if [ "${CODESPACES:-}" = true ]; then
  # Codespaces serves port 9000 over HTTPS at its own hostname.
  export CDO_OVERRIDE_DASHBOARD="$CODESPACE_NAME-9000.$GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN"
  site_url="https://$CDO_OVERRIDE_DASHBOARD"
  export CDO_HTTPS_DEVELOPMENT=true
  # A CDO_* value is parsed as YAML, where a bare https: is a mapping.
  export CDO_DEFAULT_SCHEME="'https:'"
  # With HTTPS on, bin/dashboard-server makes Rails serve HTTPS itself. The
  # Codespaces proxy already handles HTTPS and expects plain HTTP from Rails.
  dashboard_server=(env --chdir=dashboard bin/rails server --binding 0.0.0.0)
fi

# Detached, so the hook returns. The logs are in /tmp.
# Codespaces hangs up the hook's terminal before setsid has run.
trap '' HUP
(cd apps && setsid nohup yarn start --rspack > /tmp/apps-dev-server.log 2>&1 &)
(cd frontend && setsid nohup yarn dev > /tmp/frontend-dev-server.log 2>&1 &)

# Rails waits for the migrations; the other two servers do not need them.
CDO_SKIP_SEED=true CDO_BUILD_APPS=false CDO_BUILD_STUDIO=false bundle exec rake build
setsid nohup "${dashboard_server[@]}" > /tmp/dashboard-server.log 2>&1 &

# Rails answers before the apps server has compiled, and the site is broken
# until both do.
SITE_URL="$site_url" setsid nohup bash -c '
  until curl -sf -o /dev/null localhost:9000/assets/js/code-studio.js &&
    curl -sf -o /dev/null localhost:9000; do
    sleep 5
  done
  echo "Ready: $SITE_URL"
' > /tmp/site-ready.log 2>&1 &
