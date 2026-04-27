#!/usr/bin/env bash

set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
STATE_DIR="$ROOT_DIR/.dev"
PID_DIR="$STATE_DIR/pids"
LOG_DIR="$STATE_DIR/logs"

mkdir -p "$PID_DIR" "$LOG_DIR"

port_in_use() {
  local port="$1"
  lsof -tiTCP:"$port" -sTCP:LISTEN >/dev/null 2>&1
}

ensure_port_available() {
  local name="$1"
  local port="$2"
  local pid_file="$PID_DIR/$name.pid"

  if ! port_in_use "$port"; then
    return 0
  fi

  if [[ -f "$pid_file" ]]; then
    local pid
    pid="$(cat "$pid_file")"
    if [[ -n "$pid" ]] && kill -0 "$pid" 2>/dev/null; then
      return 0
    fi
  fi

  echo "Port $port is already occupied by another process, so $name cannot start." >&2
  lsof -i :"$port" >&2 || true
  return 1
}

is_running() {
  local pid_file="$1"
  if [[ ! -f "$pid_file" ]]; then
    return 1
  fi

  local pid
  pid="$(cat "$pid_file")"
  [[ -n "$pid" ]] && kill -0 "$pid" 2>/dev/null
}

start_service() {
  local name="$1"
  local script="$2"
  local pid_file="$PID_DIR/$name.pid"
  local log_file="$LOG_DIR/$name.log"

  if is_running "$pid_file"; then
    echo "$name already running (pid $(cat "$pid_file"))"
    return 0
  fi

  rm -f "$pid_file"
  echo "Starting $name..."
  nohup "$ROOT_DIR/scripts/$script" >"$log_file" 2>&1 &
  local pid=$!
  echo "$pid" >"$pid_file"
  echo "$name started (pid $pid), log: $log_file"
  sleep 1

  if ! kill -0 "$pid" 2>/dev/null; then
    echo "$name exited immediately. Recent log output:" >&2
    tail -n 40 "$log_file" >&2 || true
    rm -f "$pid_file"
    return 1
  fi
}

wait_for_http() {
  local name="$1"
  local url="$2"
  local retries="${3:-45}"

  for ((i = 1; i <= retries; i += 1)); do
    if curl -fsS "$url" >/dev/null 2>&1; then
      echo "$name ready: $url"
      return 0
    fi
    sleep 1
  done

  echo "Timed out waiting for $name: $url" >&2
  return 1
}

ensure_port_available analysis "${ANALYSIS_PORT:-8100}"
start_service analysis dev-analysis.sh
wait_for_http analysis "http://localhost:${ANALYSIS_PORT:-8100}/health"

ensure_port_available api "${API_PORT:-4000}"
start_service api dev-api.sh
wait_for_http api "http://localhost:${API_PORT:-4000}/api/v1/health"

start_service worker dev-worker.sh
sleep 2

ensure_port_available web "3000"
start_service web dev-web.sh
wait_for_http web "http://localhost:3000"

echo
echo "All local services started."
echo "Use ./scripts/dev-status.sh to inspect status."
echo "Use ./scripts/dev-down.sh to stop everything."
