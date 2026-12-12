#!/bin/bash
# usage: demo.sh start | verify | stop | reset
#
# start installs what is missing, reads the gateway signing key, tests the gateway with one request,
# starts Phoenix, and loads the prompt, dataset and check on first run.
#   SIGNING_KEY   file holding the RSA private key that signs gateway tokens. Unset, the key is read
#                 from the secret store as CDO.ai_gateway_arize_jwt_auth_key.
#   GATEWAY_URL   gateway to call (default: the preview of code-dot-org/ai-gateway#70).
set -euo pipefail
# Resolved before changing directory, so a path relative to where the caller stands still works.
if [ -f "${SIGNING_KEY:-}" ]; then
  SIGNING_KEY=$(cd "$(dirname "$SIGNING_KEY")" && pwd)/$(basename "$SIGNING_KEY")
fi
cd "$(dirname "$0")"
HERE=$PWD
VENV=$HERE/work/venv
export NO_PROXY=127.0.0.1,localhost no_proxy=127.0.0.1,localhost
GATEWAY_URL=${GATEWAY_URL:-https://claude-arize-signing-key-ai-gateway-development.code-org.workers.dev}

setup() {
  mkdir -p work
  [ -x "$VENV/bin/phoenix" ] && return
  local python=""
  for candidate in python3.13 python3.12 python3.11 python3; do
    if command -v $candidate > /dev/null && $candidate -c 'import sys; sys.exit(not (3, 11) <= sys.version_info[:2] <= (3, 15))'; then
      python=$candidate
      break
    fi
  done
  [ -n "$python" ] || { echo "Python 3.11 or newer is required (on macOS: brew install python@3.12)" >&2; exit 1; }
  echo "Installing Phoenix into work/venv (about a minute)..."
  $python -m venv "$VENV"
  # About 150 packages; a slow connection times out on pip's defaults. Finished downloads are cached, so a retry resumes.
  for attempt in 1 2 3; do
    "$VENV/bin/pip" install -q --default-timeout 120 --retries 10 arize-phoenix==22.1.0 && break
    [ $attempt -lt 3 ] || { echo "Installing Phoenix failed three times; check the connection to pypi.org and run start again." >&2; exit 1; }
    echo "Install interrupted; retrying..."
  done
}

signing_key() {
  if [ -n "${SIGNING_KEY:-}" ]; then
    cat "$SIGNING_KEY"
  else
    # Loading CDO settings can log to stdout, so keep only the key itself.
    ruby signing_key.rb 2> work/signing_key.err | sed -n '/-----BEGIN/,/-----END/p'
  fi
}

stop() {
  [ -f work/phoenix.pid ] || return 0
  pid=$(cat work/phoenix.pid)
  kill "$pid" 2>/dev/null || true
  # Wait for the port to be released, or the next start's health check can reach the old process.
  for _ in $(seq 1 30); do kill -0 "$pid" 2>/dev/null || break; sleep 1; done
  rm -f work/phoenix.pid
}

case "${1:-}" in
  start)
    [ -z "${SIGNING_KEY:-}" ] || [ -f "$SIGNING_KEY" ] || { echo "SIGNING_KEY not found: $SIGNING_KEY" >&2; exit 1; }
    setup
    stop
    key=$(signing_key || true)
    if [ -z "$key" ]; then
      echo "Could not read the gateway signing key (CDO.ai_gateway_arize_jwt_auth_key) from the secret store." >&2
      tail -3 work/signing_key.err >&2 || true
      echo "Check your AWS access, or pass the key as a file: SIGNING_KEY=/path/to/arize.pem $0 start" >&2
      exit 1
    fi
    export CODEORG_GATEWAY_URL=$GATEWAY_URL CODEORG_GATEWAY_KID=arize CODEORG_GATEWAY_SIGNING_KEY=$key
    echo "Model calls go to $GATEWAY_URL"
    "$VENV/bin/python" codeorg_gateway.py check
    PHOENIX_WORKING_DIR=$HERE/work/phoenix PHOENIX_HOST=127.0.0.1 PHOENIX_PORT=6006 nohup "$VENV/bin/python" codeorg_gateway.py serve > work/phoenix.out 2>&1 &
    echo $! > work/phoenix.pid
    for _ in $(seq 1 60); do curl -sf -o /dev/null http://127.0.0.1:6006/healthz && break; sleep 2; done
    curl -sf -o /dev/null http://127.0.0.1:6006/healthz || { echo "Phoenix did not start; see work/phoenix.out" >&2; exit 1; }
    "$VENV/bin/python" seed.py
    ;;
  verify)
    "$VENV/bin/python" verify.py
    ;;
  stop)
    stop
    ;;
  reset)
    stop
    rm -rf work/phoenix
    ;;
  *)
    echo "usage: $0 start | verify | stop | reset" >&2
    exit 1
    ;;
esac
