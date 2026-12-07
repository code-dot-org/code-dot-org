#!/bin/bash
# Runs Rails, the apps server and Vite in this terminal until Ctrl-C.
set -euo pipefail
cd "$(dirname "$0")/.."

dashboard_server=(bin/dashboard-server)

if [ "${CODESPACES:-}" = true ]; then
  # Codespaces serves port 9000 over HTTPS at its own hostname.
  export CDO_OVERRIDE_DASHBOARD="$CODESPACE_NAME-9000.$GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN"
  export CDO_HTTPS_DEVELOPMENT=true
  # A CDO_* value is parsed as YAML, where a bare https: is a mapping.
  export CDO_DEFAULT_SCHEME="'https:'"
  # With HTTPS on, bin/dashboard-server makes Rails serve HTTPS itself. The
  # Codespaces proxy already handles HTTPS and expects plain HTTP from Rails.
  dashboard_server=(env --chdir=dashboard bin/rails server --binding 0.0.0.0 --no-log-to-stdout)
fi

trap 'kill 0' EXIT
(cd apps && exec yarn start --rspack) &
(cd frontend && exec yarn dev) &
"${dashboard_server[@]}"
