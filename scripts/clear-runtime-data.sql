BEGIN;

TRUNCATE TABLE
  signal_score_breakdowns,
  signal_events,
  alerts,
  trade_reviews,
  period_reviews,
  strategy_knowledge_base,
  llm_runs,
  trade_executions,
  signal_candidates,
  environment_snapshots,
  structure_snapshots,
  indicator_snapshots,
  market_candles
RESTART IDENTITY;

COMMIT;
