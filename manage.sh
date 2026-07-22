#!/usr/bin/env bash
# Start/stop the local HelioWriter dev environment: the self-hosted Supabase
# stack (docker compose, in ~/supabase/helio-writer) and the Next.js dev
# server on port 3010.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SUPABASE_DIR="$HOME/supabase/helio-writer"
LOG_DIR="$ROOT/.local"
LOG_FILE="$LOG_DIR/next-dev.log"
PORT=3010

mkdir -p "$LOG_DIR"

# ponytail: tracking by port (not a saved pid) sidesteps setsid/nohup/npm
# process-nesting entirely -- whatever is actually bound to 3010 is, by
# definition, the thing we started (or need to stop).
port_pid() {
  ss -tlnp 2>/dev/null | grep ":$PORT " | grep -oP 'pid=\K[0-9]+' | head -1 || true
}

start() {
  echo "Starting Supabase stack..."
  (cd "$SUPABASE_DIR" && docker compose up -d)

  local pid
  pid="$(port_pid)"
  if [ -n "$pid" ]; then
    echo "Next.js dev server already running (pid $pid)."
  else
    echo "Starting Next.js dev server..."
    (cd "$ROOT" && nohup npm run dev -- -p "$PORT" >"$LOG_FILE" 2>&1 &)
    for _ in $(seq 1 30); do
      if [ -n "$(port_pid)" ]; then
        break
      fi
      sleep 1
    done
    echo "Next.js dev server started (pid $(port_pid)), logs: $LOG_FILE"
  fi
  echo "Ready: http://localhost:$PORT"
}

stop() {
  local pid
  pid="$(port_pid)"
  if [ -n "$pid" ]; then
    echo "Stopping Next.js dev server (pid $pid)..."
    kill "$pid" 2>/dev/null || true
  fi

  echo "Stopping Supabase stack..."
  (cd "$SUPABASE_DIR" && docker compose stop)
}

status() {
  local pid
  pid="$(port_pid)"
  if [ -n "$pid" ]; then
    echo "Next.js dev server: running (pid $pid)"
  else
    echo "Next.js dev server: stopped"
  fi
  (cd "$SUPABASE_DIR" && docker compose ps)
}

logs() {
  case "${2:-app}" in
    app) tail -n 200 -f "$LOG_FILE" ;;
    supabase) (cd "$SUPABASE_DIR" && docker compose logs -f --tail 200 "${3:-}") ;;
    *) echo "Usage: $0 logs {app|supabase} [service]"; exit 1 ;;
  esac
}

case "${1:-}" in
  start) start ;;
  stop) stop ;;
  restart) stop; start ;;
  status) status ;;
  logs) logs "$@" ;;
  *) echo "Usage: $0 {start|stop|restart|status|logs}"; exit 1 ;;
esac
