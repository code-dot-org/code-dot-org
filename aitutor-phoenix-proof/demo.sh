#!/bin/bash
# usage: demo.sh setup | start | stop | reset
#
# start reads:
#   GATEWAY_URL         a real gateway, e.g. a preview URL. Unset, a local stand-in is started.
#   GATEWAY_RATE_LIMIT  requests per minute per user for the stand-in (default 100000; the real gateway allows 30).
set -euo pipefail
cd "$(dirname "$0")"
HERE=$PWD
VENV=${DEMO_VENV:-$HERE/work/venv}
export NO_PROXY=127.0.0.1,localhost no_proxy=127.0.0.1,localhost
KID=arize

case "${1:-}" in
  setup)
    mkdir -p work/keys
    [ -x "$VENV/bin/phoenix" ] || { python3 -m venv "$VENV" && "$VENV/bin/pip" install -q arize-phoenix==22.1.0; }
    # arize: signs Phoenix's gateway tokens. other: only for the refusal checks.
    for name in arize other; do
      [ -f work/keys/$name.pem ] || { openssl genrsa -out work/keys/$name.pem 2048 2>/dev/null && openssl rsa -in work/keys/$name.pem -pubout -out work/keys/$name.pub.pem 2>/dev/null; }
    done
    ;;
  start)
    "$0" stop
    if [ -z "${GATEWAY_URL:-}" ]; then
      nohup "$VENV/bin/python" gateway_standin.py work/gateway.log "${GATEWAY_RATE_LIMIT:-100000}" $KID=work/keys/arize.pub.pem > work/gateway.out 2>&1 &
      echo $! > work/gateway.pid
    fi
    CODEORG_GATEWAY_URL=${GATEWAY_URL:-http://127.0.0.1:7002/} CODEORG_GATEWAY_SIGNING_KEY=$HERE/work/keys/arize.pem CODEORG_GATEWAY_KID=$KID \
      PHOENIX_WORKING_DIR=$HERE/work/phoenix PHOENIX_HOST=127.0.0.1 PHOENIX_PORT=6006 nohup "$VENV/bin/python" codeorg_gateway.py serve > work/phoenix.out 2>&1 &
    echo $! > work/phoenix.pid
    for _ in $(seq 1 60); do curl -sf -o /dev/null http://127.0.0.1:6006/healthz && break; sleep 2; done
    curl -sf -o /dev/null http://127.0.0.1:6006/healthz && echo "Phoenix is up at http://127.0.0.1:6006"
    ;;
  stop)
    for name in phoenix gateway; do
      [ -f work/$name.pid ] || continue
      pid=$(cat work/$name.pid)
      kill "$pid" 2>/dev/null || true
      # Wait for the port to be released, or the next start's health check can reach the old process.
      for _ in $(seq 1 30); do kill -0 "$pid" 2>/dev/null || break; sleep 1; done
      rm -f work/$name.pid
    done
    ;;
  reset)
    "$0" stop
    rm -rf work/phoenix work/gateway.log
    ;;
  *)
    echo "usage: $0 setup | start | stop | reset" >&2
    exit 1
    ;;
esac
