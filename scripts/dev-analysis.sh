#!/usr/bin/env bash

set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
source "$ROOT_DIR/scripts/load-env.sh"
load_project_env

cd "$ROOT_DIR/app/analysis"

# Use the environment's Python directly so the pid tracked by dev-up/dev-down
# is the actual uvicorn process instead of a short-lived conda wrapper.
export PYTHONUNBUFFERED=1

# macOS/local shell proxy variables can force websockets through a SOCKS proxy.
# For local Binance WS debugging we prefer a direct connection unless the user
# explicitly opts back into system proxy handling.
if [[ "${ANALYSIS_ALLOW_SYSTEM_PROXY:-false}" != "true" ]]; then
  unset ALL_PROXY all_proxy HTTP_PROXY http_proxy HTTPS_PROXY https_proxy
fi

exec /opt/anaconda3/envs/btc_strategy/bin/python -m uvicorn src.api:app \
  --host "${ANALYSIS_HOST:-0.0.0.0}" \
  --port "${ANALYSIS_PORT:-8100}"
