#!/bin/bash
# Usage: forward.sh [serial] [port]
#
# Forwards localhost:<port> (default 9222) to the DevTools socket of the
# running org.codeai process and prints the port. Debug builds only. Without
# a serial, adb picks the only attached device.
set -euo pipefail

serial=${1:-}
port=${2:-9222}
adb=(adb)
if [ -n "$serial" ]; then
  adb+=(-s "$serial")
fi

pid=$("${adb[@]}" shell pidof org.codeai | tr -d '\r' || true)
if [ -z "$pid" ]; then
  echo "org.codeai is not running" >&2
  exit 1
fi
socket="webview_devtools_remote_$pid"
if ! "${adb[@]}" shell cat /proc/net/unix | grep -q "$socket"; then
  echo "no $socket: a release build, or the WebView has not started yet" >&2
  exit 1
fi
"${adb[@]}" forward "tcp:$port" "localabstract:$socket" >/dev/null
echo "$port"
