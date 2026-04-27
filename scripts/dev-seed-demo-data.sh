#!/usr/bin/env bash

set -euo pipefail

root_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
source "$root_dir/scripts/load-env.sh"
load_project_env "$root_dir/.env"

if [[ -z "${DATABASE_URL:-}" ]]; then
  echo "DATABASE_URL is not configured." >&2
  exit 1
fi

mode="${1:-full}"

case "$mode" in
  snapshots|signals|full)
    ;;
  *)
    echo "Usage: ./scripts/dev-seed-demo-data.sh [snapshots|signals|full]" >&2
    exit 1
    ;;
esac

echo "Seeding demo runtime data for BTC/ETH (mode: $mode)..."
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f "$root_dir/scripts/seed-demo-runtime.sql"

if [[ "$mode" == "signals" ]]; then
  psql "$DATABASE_URL" -v ON_ERROR_STOP=1 <<'SQL'
DELETE FROM trade_reviews
WHERE trade_uuid IN ('demo_trade_btc_tp_001');

DELETE FROM period_reviews
WHERE summary ILIKE '演示%';

DELETE FROM strategy_knowledge_base
WHERE title IN (
  '演示知识：趋势回踩在顺势环境中的胜率更高',
  '演示知识：假突破反转需要等待收回确认'
);

DELETE FROM llm_runs
WHERE run_uuid IN (
  'demo_llm_market_summary_btc_001',
  'demo_llm_signal_judge_btc_001'
);

DELETE FROM trade_executions
WHERE trade_uuid IN ('demo_trade_btc_tp_001');
SQL
fi

if [[ "$mode" == "snapshots" ]]; then
  psql "$DATABASE_URL" -v ON_ERROR_STOP=1 <<'SQL'
DELETE FROM signal_score_breakdowns
WHERE signal_uuid IN (
  'demo_sig_btc_watch_001',
  'demo_sig_eth_invalidated_001',
  'demo_sig_btc_tp_001'
);

DELETE FROM signal_events
WHERE signal_uuid IN (
  'demo_sig_btc_watch_001',
  'demo_sig_eth_invalidated_001',
  'demo_sig_btc_tp_001'
);

DELETE FROM alerts
WHERE signal_uuid IN (
  'demo_sig_btc_watch_001',
  'demo_sig_btc_tp_001'
);

DELETE FROM trade_reviews
WHERE trade_uuid IN ('demo_trade_btc_tp_001');

DELETE FROM period_reviews
WHERE summary ILIKE '演示%';

DELETE FROM strategy_knowledge_base
WHERE title IN (
  '演示知识：趋势回踩在顺势环境中的胜率更高',
  '演示知识：假突破反转需要等待收回确认'
);

DELETE FROM llm_runs
WHERE run_uuid IN (
  'demo_llm_market_summary_btc_001',
  'demo_llm_signal_judge_btc_001'
);

DELETE FROM trade_executions
WHERE trade_uuid IN ('demo_trade_btc_tp_001');

DELETE FROM signal_candidates
WHERE signal_uuid IN (
  'demo_sig_btc_watch_001',
  'demo_sig_eth_invalidated_001',
  'demo_sig_btc_tp_001'
);
SQL
fi

echo "Demo runtime data ready."
