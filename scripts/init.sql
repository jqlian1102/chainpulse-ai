CREATE TABLE symbols (
  id BIGSERIAL PRIMARY KEY,
  symbol VARCHAR(32) NOT NULL UNIQUE,
  base_asset VARCHAR(16) NOT NULL,
  quote_asset VARCHAR(16) NOT NULL,
  market_type VARCHAR(16) NOT NULL DEFAULT 'perp',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE market_candles (
  id BIGSERIAL PRIMARY KEY,
  symbol VARCHAR(32) NOT NULL,
  timeframe VARCHAR(8) NOT NULL,
  candle_time TIMESTAMPTZ NOT NULL,
  open NUMERIC(20,8) NOT NULL,
  high NUMERIC(20,8) NOT NULL,
  low NUMERIC(20,8) NOT NULL,
  close NUMERIC(20,8) NOT NULL,
  volume NUMERIC(28,8) NOT NULL,
  source VARCHAR(32) NOT NULL DEFAULT 'binance',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (symbol, timeframe, candle_time)
);

CREATE INDEX idx_candles_brin ON market_candles USING BRIN (candle_time);
CREATE INDEX idx_candles_symbol_tf ON market_candles (symbol, timeframe, candle_time DESC);

CREATE TABLE indicator_snapshots (
  id BIGSERIAL PRIMARY KEY,
  symbol VARCHAR(32) NOT NULL,
  timeframe VARCHAR(8) NOT NULL,
  snapshot_time TIMESTAMPTZ NOT NULL,
  ema7 NUMERIC(20,8),
  ema21 NUMERIC(20,8),
  ema55 NUMERIC(20,8),
  ema100 NUMERIC(20,8),
  ema200 NUMERIC(20,8),
  atr NUMERIC(20,8),
  volatility_score NUMERIC(10,4),
  trend_slope_score NUMERIC(10,4),
  volume_sma20 NUMERIC(20,8),
  relative_volume NUMERIC(10,4),
  volume_trend VARCHAR(16),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (symbol, timeframe, snapshot_time)
);

CREATE TABLE structure_snapshots (
  id BIGSERIAL PRIMARY KEY,
  symbol VARCHAR(32) NOT NULL,
  timeframe VARCHAR(8) NOT NULL,
  snapshot_time TIMESTAMPTZ NOT NULL,
  structure_label VARCHAR(64),
  recent_high NUMERIC(20,8),
  recent_low NUMERIC(20,8),
  breakout_status VARCHAR(32),
  fake_break_status VARCHAR(32),
  structure_health VARCHAR(32),
  support_zone_low NUMERIC(20,8),
  support_zone_high NUMERIC(20,8),
  resistance_zone_low NUMERIC(20,8),
  resistance_zone_high NUMERIC(20,8),
  distance_to_support NUMERIC(20,8),
  distance_to_resistance NUMERIC(20,8),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (symbol, timeframe, snapshot_time)
);

CREATE TABLE environment_snapshots (
  id BIGSERIAL PRIMARY KEY,
  symbol VARCHAR(32) NOT NULL,
  snapshot_time TIMESTAMPTZ NOT NULL,
  environment_label VARCHAR(64) NOT NULL,
  environment_confidence NUMERIC(10,4),
  strategy_bias VARCHAR(32),
  trade_permission BOOLEAN NOT NULL,
  no_trade_reason TEXT,
  context_4h VARCHAR(64),
  context_1h VARCHAR(64),
  context_15m VARCHAR(64),
  context_5m VARCHAR(64),
  alignment_status VARCHAR(32),
  alignment_confidence VARCHAR(16),
  risk_level VARCHAR(16),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (symbol, snapshot_time)
);

CREATE TABLE signal_candidates (
  id BIGSERIAL PRIMARY KEY,
  signal_uuid VARCHAR(64) NOT NULL UNIQUE,
  symbol VARCHAR(32) NOT NULL,
  setup_type VARCHAR(64) NOT NULL,
  direction VARCHAR(8) NOT NULL,
  environment_label VARCHAR(64),
  context_4h VARCHAR(64),
  context_1h VARCHAR(64),
  context_15m VARCHAR(64),
  context_5m VARCHAR(64),
  alignment_status VARCHAR(32),
  trigger_status VARCHAR(32),
  invalidation_status VARCHAR(32),
  entry_zone_low NUMERIC(20,8),
  entry_zone_high NUMERIC(20,8),
  stop_loss NUMERIC(20,8),
  take_profit_1 NUMERIC(20,8),
  take_profit_2 NUMERIC(20,8),
  rr_estimate NUMERIC(10,4),
  rule_score NUMERIC(10,4),
  llm_score NUMERIC(10,4),
  final_score NUMERIC(10,4),
  confidence_level VARCHAR(16),
  position_hint VARCHAR(16),
  push_decision BOOLEAN NOT NULL DEFAULT FALSE,
  signal_status VARCHAR(32) NOT NULL DEFAULT 'created',
  risk_flags JSONB,
  score_breakdown JSONB,
  do_reason TEXT,
  no_trade_reason TEXT,
  expires_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_signals_symbol_status ON signal_candidates (symbol, signal_status);
CREATE INDEX idx_signals_created ON signal_candidates (created_at DESC);
CREATE INDEX idx_signals_score ON signal_candidates (final_score DESC) WHERE push_decision = TRUE;

CREATE TABLE signal_score_breakdowns (
  id BIGSERIAL PRIMARY KEY,
  signal_uuid VARCHAR(64) NOT NULL REFERENCES signal_candidates(signal_uuid),
  score_item VARCHAR(64) NOT NULL,
  score_value NUMERIC(10,4) NOT NULL,
  max_value NUMERIC(10,4) NOT NULL,
  score_source VARCHAR(16) NOT NULL,
  score_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_score_breakdown_uuid ON signal_score_breakdowns (signal_uuid);

CREATE TABLE signal_events (
  id BIGSERIAL PRIMARY KEY,
  signal_uuid VARCHAR(64) NOT NULL REFERENCES signal_candidates(signal_uuid),
  event_type VARCHAR(32) NOT NULL,
  from_status VARCHAR(32),
  to_status VARCHAR(32),
  event_time TIMESTAMPTZ NOT NULL,
  event_payload JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_signal_events_uuid ON signal_events (signal_uuid, event_time);

CREATE TABLE alerts (
  id BIGSERIAL PRIMARY KEY,
  signal_uuid VARCHAR(64) REFERENCES signal_candidates(signal_uuid),
  channel VARCHAR(16) NOT NULL,
  alert_type VARCHAR(32) NOT NULL,
  content_text TEXT,
  delivery_status VARCHAR(16) NOT NULL DEFAULT 'pending',
  retry_count INT NOT NULL DEFAULT 0,
  max_retries INT NOT NULL DEFAULT 3,
  next_retry_at TIMESTAMPTZ,
  delivered_at TIMESTAMPTZ,
  error_message TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_alerts_status ON alerts (delivery_status) WHERE delivery_status IN ('pending', 'retrying');

CREATE TABLE trade_executions (
  id BIGSERIAL PRIMARY KEY,
  trade_uuid VARCHAR(64) NOT NULL UNIQUE,
  signal_uuid VARCHAR(64) REFERENCES signal_candidates(signal_uuid),
  symbol VARCHAR(32) NOT NULL,
  direction VARCHAR(8) NOT NULL,
  entered_at TIMESTAMPTZ,
  entry_price NUMERIC(20,8),
  exited_at TIMESTAMPTZ,
  exit_price NUMERIC(20,8),
  stop_loss NUMERIC(20,8),
  take_profit NUMERIC(20,8),
  result_label VARCHAR(32),
  pnl_amount NUMERIC(20,8),
  pnl_percent NUMERIC(10,4),
  rr_realized NUMERIC(10,4),
  executed_by_user BOOLEAN NOT NULL DEFAULT TRUE,
  followed_plan BOOLEAN,
  execution_notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_trades_symbol ON trade_executions (symbol, created_at DESC);

CREATE TABLE trade_reviews (
  id BIGSERIAL PRIMARY KEY,
  trade_uuid VARCHAR(64) NOT NULL REFERENCES trade_executions(trade_uuid),
  review_time TIMESTAMPTZ NOT NULL,
  execution_quality VARCHAR(32),
  outcome_quality VARCHAR(32),
  model_effectiveness TEXT,
  ai_summary TEXT,
  key_lesson TEXT,
  improvement_suggestions TEXT,
  tags JSONB,
  review_status VARCHAR(16) NOT NULL DEFAULT 'completed',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_trade_reviews_uuid ON trade_reviews (trade_uuid);

CREATE TABLE period_reviews (
  id BIGSERIAL PRIMARY KEY,
  review_type VARCHAR(16) NOT NULL,
  period_start TIMESTAMPTZ NOT NULL,
  period_end TIMESTAMPTZ NOT NULL,
  total_trades INT,
  win_rate NUMERIC(10,4),
  avg_rr NUMERIC(10,4),
  best_setup_type VARCHAR(64),
  worst_setup_type VARCHAR(64),
  summary JSONB,
  high_risk_patterns JSONB,
  execution_biases JSONB,
  review_status VARCHAR(16) NOT NULL DEFAULT 'completed',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (review_type, period_start)
);

CREATE TABLE strategy_knowledge_base (
  id BIGSERIAL PRIMARY KEY,
  knowledge_type VARCHAR(32) NOT NULL,
  setup_type VARCHAR(64),
  market_condition VARCHAR(64),
  title VARCHAR(255) NOT NULL,
  summary TEXT NOT NULL,
  success_pattern TEXT,
  failure_pattern TEXT,
  suggested_action TEXT,
  sample_size INT DEFAULT 0,
  win_rate NUMERIC(10,4),
  confidence_level VARCHAR(16),
  source_review_ids JSONB,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  superseded_by INT REFERENCES strategy_knowledge_base(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_knowledge_active ON strategy_knowledge_base (is_active, knowledge_type);

CREATE TABLE llm_runs (
  id BIGSERIAL PRIMARY KEY,
  run_uuid VARCHAR(64) NOT NULL UNIQUE,
  task_type VARCHAR(32) NOT NULL,
  related_entity_type VARCHAR(32),
  related_entity_id VARCHAR(64),
  model_name VARCHAR(64) NOT NULL,
  prompt_version VARCHAR(32),
  input_payload JSONB,
  output_payload JSONB,
  token_in INT,
  token_out INT,
  latency_ms INT,
  status VARCHAR(16) NOT NULL,
  error_message TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_llm_runs_task ON llm_runs (task_type, created_at DESC);
CREATE INDEX idx_llm_runs_entity ON llm_runs (related_entity_type, related_entity_id);

CREATE TABLE system_settings (
  id BIGSERIAL PRIMARY KEY,
  key VARCHAR(128) NOT NULL UNIQUE,
  value JSONB NOT NULL,
  description TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
