#!/bin/bash
# Usage: forward.sh [serial] [port]
#
# Forwards localhost:<port> (default 9222) to the DevTools socket of the
# org.codeai process of the device's current user and prints the port. Debug
# builds only. Without a serial, adb picks the only attached device.
#
# Each Amazon Kids child profile is an Android user with its own app
# process, so the app can run once per profile.
set -euo pipefail

serial=${1:-}
port=${2:-9222}
adb=(adb)
if [ -n "$serial" ]; then
  adb+=(-s "$serial")
fi

user=$("${adb[@]}" shell am get-current-user | tr -d '\r')
# App processes run as u<user>_a<app id>.
pid=$("${adb[@]}" shell ps -A -o PID,USER,NAME | tr -d '\r' |
  awk -v owner="u${user}_" '$3 == "org.codeai" && index($2, owner) == 1 {print $1}')
if [ -z "$pid" ]; then
  echo "org.codeai is not running for user $user" >&2
  exit 1
fi
if [ "$(wc -w <<<"$pid")" -gt 1 ]; then
  echo "more than one org.codeai process for user $user: $pid" >&2
  exit 1
fi
socket="webview_devtools_remote_$pid"
sockets=$("${adb[@]}" shell cat /proc/net/unix | tr -d '\r')
# The whole name, so process 12 does not find process 123's socket.
if ! awk -v name="@$socket" '$NF == name {found = 1} END {exit !found}' <<<"$sockets"; then
  echo "no $socket: a release build, or the WebView has not started yet" >&2
  exit 1
fi
"${adb[@]}" forward "tcp:$port" "localabstract:$socket" >/dev/null
echo "$port"
