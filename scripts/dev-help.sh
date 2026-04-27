#!/usr/bin/env bash

set -euo pipefail

cat <<'EOF'
Local development scripts:

  ./scripts/dev-up.sh
  ./scripts/dev-down.sh
  ./scripts/dev-status.sh
  ./scripts/dev-clear-data.sh
  ./scripts/dev-seed-demo-data.sh
  ./scripts/dev-telegram-summary-once.sh
  ./scripts/dev-analysis.sh
  ./scripts/dev-api.sh
  ./scripts/dev-worker.sh
  ./scripts/dev-web.sh

Recommended startup order:
  1. ./scripts/dev-up.sh

Logs and pid files:
  ./.dev/logs/
  ./.dev/pids/
EOF
