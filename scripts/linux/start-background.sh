#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
RUN_DIR="$ROOT/run"
LOG_DIR="$ROOT/logs"
PID_FILE="$RUN_DIR/studio.pid"
STUDIO_LOG="$LOG_DIR/studio.log"
PORT="${1:-${FOUNDRY_PORT:-8787}}"

mkdir -p "$RUN_DIR" "$LOG_DIR"

if [[ -f "$PID_FILE" ]] && kill -0 "$(cat "$PID_FILE")" 2>/dev/null; then
  echo "Profile Studio 已在執行（PID $(cat "$PID_FILE")）：http://127.0.0.1:$PORT/"
  exit 0
fi
rm -f "$PID_FILE"

if [[ ! -f "$ROOT/frontend/dist/index.html" ]]; then
  echo "尚未建置前端畫面，請先執行：python3 run.py check" >&2
  exit 1
fi

cd "$ROOT"
FOUNDRY_PORT="$PORT" setsid nohup python3 run.py start --port "$PORT" >>"$STUDIO_LOG" 2>&1 </dev/null &
PID=$!
echo "$PID" > "$PID_FILE"

for _ in $(seq 1 60); do
  if curl -fsS "http://127.0.0.1:$PORT/api/health" >/dev/null 2>&1; then
    echo "Profile Studio 已背景啟動（PID $PID）：http://127.0.0.1:$PORT/"
    exit 0
  fi
  if ! kill -0 "$PID" 2>/dev/null; then
    break
  fi
  sleep 1
done

rm -f "$PID_FILE"
kill -TERM -- "-$PID" 2>/dev/null || true
echo "啟動失敗，請查看 $STUDIO_LOG（埠 $PORT 是否已被占用？）" >&2
exit 1
