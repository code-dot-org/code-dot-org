#!/bin/bash
# usage: demo.sh start | verify | stop | reset
#
# start installs what is missing, starts Phoenix, and loads the prompt, dataset and scorer on first run.
#   GATEWAY_URL   a real gateway to call. Unset, a local stand-in with canned replies is started.
#   SIGNING_KEY   RSA private key that signs gateway tokens. Unset, a test key is generated.
set -euo pipefail
cd "$(dirname "$0")"
HERE=$PWD
VENV=$HERE/work/venv
export NO_PROXY=127.0.0.1,localhost no_proxy=127.0.0.1,localhost
KID=arize

setup() {
  mkdir -p work/keys
  if [ ! -x "$VENV/bin/phoenix" ]; then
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
    "$VENV/bin/pip" install -q arize-phoenix==22.1.0
  fi
  # arize: signs gateway tokens when SIGNING_KEY is unset. other: only for verify's refusal checks.
  for name in arize other; do
    [ -f work/keys/$name.pem ] || { openssl genrsa -out work/keys/$name.pem 2048 2>/dev/null && openssl rsa -in work/keys/$name.pem -pubout -out work/keys/$name.pub.pem 2>/dev/null; }
  done
}

stop() {
  for name in phoenix gateway; do
    [ -f work/$name.pid ] || continue
    pid=$(cat work/$name.pid)
    kill "$pid" 2>/dev/null || true
    # Wait for the port to be released, or the next start's health check can reach the old process.
    for _ in $(seq 1 30); do kill -0 "$pid" 2>/dev/null || break; sleep 1; done
    rm -f work/$name.pid
  done
}

case "${1:-}" in
  start)
    setup
    stop
    if [ -z "${GATEWAY_URL:-}" ]; then
      nohup "$VENV/bin/python" gateway_standin.py work/gateway.log "${GATEWAY_RATE_LIMIT:-100000}" $KID=work/keys/arize.pub.pem > work/gateway.out 2>&1 &
      echo $! > work/gateway.pid
      echo "Model calls go to the local stand-in (canned replies)."
    else
      echo "Model calls go to $GATEWAY_URL"
    fi
    signing_key=${SIGNING_KEY:-$HERE/work/keys/arize.pem}
    [ -f "$signing_key" ] || { echo "SIGNING_KEY not found: $signing_key" >&2; exit 1; }
    CODEORG_GATEWAY_URL=${GATEWAY_URL:-http://127.0.0.1:7002/} CODEORG_GATEWAY_SIGNING_KEY=$(cd "$(dirname "$signing_key")" && pwd)/$(basename "$signing_key") CODEORG_GATEWAY_KID=$KID \
      PHOENIX_WORKING_DIR=$HERE/work/phoenix PHOENIX_HOST=127.0.0.1 PHOENIX_PORT=6006 nohup "$VENV/bin/python" codeorg_gateway.py serve > work/phoenix.out 2>&1 &
    echo $! > work/phoenix.pid
    for _ in $(seq 1 60); do curl -sf -o /dev/null http://127.0.0.1:6006/healthz && break; sleep 2; done
    curl -sf -o /dev/null http://127.0.0.1:6006/healthz || { echo "Phoenix did not start; see work/phoenix.out" >&2; exit 1; }
    "$VENV/bin/python" seed.py
    ;;
  verify)
    [ -f work/gateway.pid ] || { echo "verify reads the local stand-in's log; it does not apply to a real gateway" >&2; exit 1; }
    "$VENV/bin/python" verify.py
    ;;
  stop)
    stop
    ;;
  reset)
    stop
    rm -rf work/phoenix work/gateway.log
    ;;
  *)
    echo "usage: $0 start | verify | stop | reset" >&2
    exit 1
    ;;
esac
