#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
PID_FILE="$ROOT/run/studio.pid"
PORT="${1:-${FOUNDRY_PORT:-8787}}"

if [[ ! -f "$PID_FILE" ]] || ! kill -0 "$(cat "$PID_FILE")" 2>/dev/null; then
  echo "Profile Studio 未在執行。"
  exit 1
fi

if curl -fsS "http://127.0.0.1:$PORT/api/health" >/dev/null 2>&1; then
  HEALTH="正常"
else
  HEALTH="無回應"
fi
echo "Profile Studio 執行中（PID $(cat "$PID_FILE")），健康檢查：$HEALTH，http://127.0.0.1:$PORT/"
