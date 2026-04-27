#!/usr/bin/env bash

set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
source "$ROOT_DIR/scripts/load-env.sh"
load_project_env
PID_DIR="$ROOT_DIR/.dev/pids"
SERVICES=(web worker api analysis)

service_port() {
  case "$1" in
    analysis) echo "${ANALYSIS_PORT:-8100}" ;;
    api) echo "${API_PORT:-4000}" ;;
    web) echo "3000" ;;
    *) echo "" ;;
  esac
}

kill_port_listener() {
  local name="$1"
  local port
  port="$(service_port "$name")"

  if [[ -z "$port" ]]; then
    return 0
  fi

  local pids
  pids="$(lsof -tiTCP:"$port" -sTCP:LISTEN 2>/dev/null || true)"

  if [[ -z "$pids" ]]; then
    return 0
  fi

  echo "Stopping $name listeners on port $port: $pids"
  for listener_pid in $pids; do
    kill "$listener_pid" 2>/dev/null || true
  done

  sleep 1

  pids="$(lsof -tiTCP:"$port" -sTCP:LISTEN 2>/dev/null || true)"
  if [[ -n "$pids" ]]; then
    echo "Force stopping $name listeners on port $port: $pids"
    for listener_pid in $pids; do
      kill -9 "$listener_pid" 2>/dev/null || true
    done
  fi
}

stop_service() {
  local name="$1"
  local pid_file="$PID_DIR/$name.pid"

  if [[ ! -f "$pid_file" ]]; then
    echo "$name not running"
    return 0
  fi

  local pid
  pid="$(cat "$pid_file")"

  if [[ -z "$pid" ]] || ! kill -0 "$pid" 2>/dev/null; then
    echo "$name stale pid file removed"
    rm -f "$pid_file"
    return 0
  fi

  echo "Stopping $name (pid $pid)..."
  kill "$pid" 2>/dev/null || true

  for _ in {1..10}; do
    if ! kill -0 "$pid" 2>/dev/null; then
      rm -f "$pid_file"
      echo "$name stopped"
      return 0
    fi
    sleep 1
  done

  echo "Force stopping $name (pid $pid)..."
  kill -9 "$pid" 2>/dev/null || true
  rm -f "$pid_file"
  kill_port_listener "$name"
  return 0
}

for service in "${SERVICES[@]}"; do
  stop_service "$service"
  kill_port_listener "$service"
done
