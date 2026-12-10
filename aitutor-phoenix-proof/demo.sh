#!/bin/bash
# usage: demo.sh setup | start | stop | reset
set -euo pipefail
cd "$(dirname "$0")"
HERE=$PWD
VENV=${DEMO_VENV:-$HERE/work/venv}
export GEM_HOME=${DEMO_GEM_HOME:-$HERE/work/gems}
export GEM_PATH=$GEM_HOME
export NO_PROXY=127.0.0.1,localhost no_proxy=127.0.0.1,localhost
KID=eval-development

case "${1:-}" in
  setup)
    mkdir -p work/keys
    [ -x "$VENV/bin/phoenix" ] || { python3 -m venv "$VENV" && "$VENV/bin/pip" install -q arize-phoenix==22.1.0; }
    [ -x "$GEM_HOME/bin/puma" ] || gem install --no-document jwt rack rackup puma
    # client: proves the caller is the eval tool. signing: signs gateway tokens. other: only for the refusal checks.
    for name in client signing other; do
      [ -f work/keys/$name.pem ] || { openssl genrsa -out work/keys/$name.pem 2048 2>/dev/null && openssl rsa -in work/keys/$name.pem -pubout -out work/keys/$name.pub.pem 2>/dev/null; }
    done
    ;;
  start)
    "$0" stop
    nohup "$VENV/bin/python" gateway_standin.py work/gateway.log $KID=work/keys/signing.pub.pem > work/gateway.out 2>&1 &
    echo $! > work/gateway.pid
    EVAL_CLIENT_PUBLIC_KEY=work/keys/client.pub.pem EVAL_SIGNING_KEY=work/keys/signing.pem EVAL_KID=$KID GATEWAY_URL=http://127.0.0.1:7002/ \
      nohup "$GEM_HOME/bin/puma" -b tcp://127.0.0.1:7001 -t 16:32 eval_proxy.ru > work/proxy.out 2>&1 &
    echo $! > work/proxy.pid
    # Phoenix gets the proof as its Gemini key and the proxy as Gemini's address. To use a
    # running dashboard instead of the stand-in, set EVAL_PROXY_URL=http://localhost:3000/ai_eval_proxy.
    GEMINI_API_KEY=$(ruby mint_proof.rb work/keys/client.pem) GOOGLE_GEMINI_BASE_URL=${EVAL_PROXY_URL:-http://127.0.0.1:7001/ai_eval_proxy} \
      PHOENIX_WORKING_DIR=$HERE/work/phoenix PHOENIX_HOST=127.0.0.1 PHOENIX_PORT=6006 nohup "$VENV/bin/phoenix" serve > work/phoenix.out 2>&1 &
    echo $! > work/phoenix.pid
    for _ in $(seq 1 60); do curl -sf -o /dev/null http://127.0.0.1:6006/healthz && break; sleep 2; done
    curl -sf -o /dev/null http://127.0.0.1:6006/healthz && echo "Phoenix is up at http://127.0.0.1:6006"
    ;;
  stop)
    for name in phoenix proxy gateway; do
      [ -f work/$name.pid ] && kill "$(cat work/$name.pid)" 2>/dev/null || true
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
