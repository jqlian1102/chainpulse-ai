# 数据库表设计（PostgreSQL）

> 本文档是所有数据表的唯一 source of truth。

---

## 1. symbols

```sql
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
```

用途：管理支持的标的。

---

## 2. market_candles

```sql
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
```

用途：存储原始 K 线数据。BRIN 索引优化时序查询。

---

## 3. indicator_snapshots

```sql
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
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (symbol, timeframe, snapshot_time)
);
```

用途：存储技术指标快照。

---

## 4. structure_snapshots

```sql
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
```

用途：存储结构分析快照。

---

## 5. environment_snapshots

```sql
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
  risk_level VARCHAR(16),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (symbol, snapshot_time)
);
```

用途：存储环境判断快照。按 symbol 聚合（不按 timeframe 拆分）。

---

## 6. signal_candidates

```sql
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
```

用途：存储候选信号与最终信号结果。

---

## 7. signal_score_breakdowns

```sql
CREATE TABLE signal_score_breakdowns (
  id BIGSERIAL PRIMARY KEY,
  signal_uuid VARCHAR(64) NOT NULL REFERENCES signal_candidates(signal_uuid),
  score_item VARCHAR(64) NOT NULL,
  score_value NUMERIC(10,4) NOT NULL,
  max_value NUMERIC(10,4) NOT NULL,
  score_source VARCHAR(16) NOT NULL,  -- 'rule' | 'llm'
  score_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_score_breakdown_uuid ON signal_score_breakdowns (signal_uuid);
```

用途：存储评分分项明细。

---

## 8. signal_events

```sql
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
```

用途：记录信号生命周期事件。详见 [信号生命周期](06-signal-lifecycle.md)。

---

## 9. alerts

```sql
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
```

用途：记录推送消息。signal_uuid 可为 null（如定时摘要推送不关联信号）。

---

## 10. trade_executions

```sql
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
```

用途：记录实际交易执行与结果。

---

## 11. trade_reviews

```sql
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
```

用途：存储**单笔交易复盘**结果。

---

## 12. period_reviews

```sql
CREATE TABLE period_reviews (
  id BIGSERIAL PRIMARY KEY,
  review_type VARCHAR(16) NOT NULL,  -- 'weekly' | 'monthly'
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
```

用途：存储**周 / 月复盘**结果。与 trade_reviews 拆分，避免字段混乱。

---

## 13. strategy_knowledge_base

```sql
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
```

用途：沉淀知识条目。`is_active` + `superseded_by` 支持知识更新迭代。

---

## 14. llm_runs

```sql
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
```

用途：记录每次 LLM 调用，用于审计、成本统计、Prompt 对比。

---

## 15. system_settings

```sql
CREATE TABLE system_settings (
  id BIGSERIAL PRIMARY KEY,
  key VARCHAR(128) NOT NULL UNIQUE,
  value JSONB NOT NULL,
  description TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

用途：动态系统配置，替代硬编码。

### 初始化数据

```sql
INSERT INTO system_settings (key, value, description) VALUES
  ('score_threshold_push', '65', '信号推送最低分数'),
  ('min_rr', '1.5', '最低风险收益比'),
  ('signal_expire_hours', '4', '信号有效时间窗口（小时）'),
  ('llm_enabled', 'true', '是否启用 LLM'),
  ('telegram_enabled', 'true', '是否启用 Telegram 推送'),
  ('active_symbols', '["BTCUSDT","ETHUSDT"]', '激活标的列表'),
  ('active_timeframes', '["4h","1h","15m","5m"]', '激活周期列表'),
  ('llm_primary_model', '"claude-haiku-4-5-20251001"', '主 LLM 模型'),
  ('llm_backup_model', '"gpt-4o-mini"', '备用 LLM 模型');
```

---

## 16. 初始化脚本位置

```
scripts/init.sql   — 建表语句
scripts/seed.sql   — 初始数据（symbols + system_settings）
```
