#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
PID_FILE="$ROOT/run/studio.pid"

if [[ ! -f "$PID_FILE" ]] || ! kill -0 "$(cat "$PID_FILE")" 2>/dev/null; then
  rm -f "$PID_FILE"
  echo "Profile Studio 未在執行。"
  exit 0
fi

PID="$(cat "$PID_FILE")"
kill -TERM -- "-$PID" 2>/dev/null || kill -TERM "$PID" 2>/dev/null || true
for _ in $(seq 1 15); do
  kill -0 -- "-$PID" 2>/dev/null || kill -0 "$PID" 2>/dev/null || break
  sleep 1
done
rm -f "$PID_FILE"
echo "Profile Studio 已停止（PID $PID）。"
