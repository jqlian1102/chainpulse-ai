#!/usr/bin/env bash

set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
PID_DIR="$ROOT_DIR/.dev/pids"
SERVICES=(analysis api worker web)

for service in "${SERVICES[@]}"; do
  pid_file="$PID_DIR/$service.pid"
  if [[ -f "$pid_file" ]]; then
    pid="$(cat "$pid_file")"
    if [[ -n "$pid" ]] && kill -0 "$pid" 2>/dev/null; then
      echo "$service: running (pid $pid)"
    else
      echo "$service: stale pid file"
    fi
  else
    echo "$service: stopped"
  fi
done
