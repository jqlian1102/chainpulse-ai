BEGIN;

INSERT INTO symbols (symbol, base_asset, quote_asset, market_type, is_active)
VALUES
  ('BTCUSDT', 'BTC', 'USDT', 'perp', TRUE),
  ('ETHUSDT', 'ETH', 'USDT', 'perp', TRUE)
ON CONFLICT (symbol) DO UPDATE
SET
  is_active = EXCLUDED.is_active,
  updated_at = NOW();

INSERT INTO system_settings (key, value, description)
VALUES
  ('active_symbols', '["BTCUSDT","ETHUSDT"]'::jsonb, '演示模式仅启用 BTC / ETH。'),
  ('active_timeframes', '["4h","1h","15m","5m"]'::jsonb, '演示模式默认展示四个核心周期。')
ON CONFLICT (key) DO UPDATE
SET
  value = EXCLUDED.value,
  description = EXCLUDED.description,
  updated_at = NOW();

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

DELETE FROM trade_executions
WHERE trade_uuid IN ('demo_trade_btc_tp_001');

DELETE FROM signal_candidates
WHERE signal_uuid IN (
  'demo_sig_btc_watch_001',
  'demo_sig_eth_invalidated_001',
  'demo_sig_btc_tp_001'
);

DELETE FROM llm_runs
WHERE run_uuid IN (
  'demo_llm_market_summary_btc_001',
  'demo_llm_signal_judge_btc_001'
);

DELETE FROM strategy_knowledge_base
WHERE title IN (
  '演示知识：趋势回踩在顺势环境中的胜率更高',
  '演示知识：假突破反转需要等待收回确认'
);

DELETE FROM market_candles
WHERE source = 'demo_seed';

WITH clock AS (
  SELECT date_trunc('minute', NOW()) AS ts
)
INSERT INTO market_candles (
  symbol,
  timeframe,
  candle_time,
  open,
  high,
  low,
  close,
  volume,
  source
)
SELECT
  seed.symbol,
  seed.timeframe,
  clock.ts - seed.offset_value,
  seed.open_price::numeric,
  seed.high_price::numeric,
  seed.low_price::numeric,
  seed.close_price::numeric,
  seed.volume_value::numeric,
  'demo_seed'
FROM clock
CROSS JOIN (
  VALUES
    ('BTCUSDT', '4h', INTERVAL '4 hours', '83600.00000000', '84400.00000000', '83280.00000000', '84210.00000000', '1234.56780000'),
    ('BTCUSDT', '1h', INTERVAL '1 hour', '84020.00000000', '84360.00000000', '83880.00000000', '84240.00000000', '468.22110000'),
    ('BTCUSDT', '15m', INTERVAL '15 minutes', '84160.00000000', '84310.00000000', '84080.00000000', '84280.00000000', '126.88450000'),
    ('BTCUSDT', '5m', INTERVAL '5 minutes', '84210.00000000', '84320.00000000', '84170.00000000', '84295.00000000', '52.11040000'),
    ('ETHUSDT', '4h', INTERVAL '4 hours', '3180.00000000', '3218.00000000', '3162.00000000', '3205.00000000', '8543.88000000'),
    ('ETHUSDT', '1h', INTERVAL '1 hour', '3200.00000000', '3210.00000000', '3188.00000000', '3196.00000000', '2641.77400000'),
    ('ETHUSDT', '15m', INTERVAL '15 minutes', '3198.00000000', '3204.00000000', '3187.00000000', '3191.00000000', '724.66000000'),
    ('ETHUSDT', '5m', INTERVAL '5 minutes', '3193.00000000', '3198.00000000', '3189.00000000', '3190.00000000', '215.90400000')
) AS seed(symbol, timeframe, offset_value, open_price, high_price, low_price, close_price, volume_value);

WITH clock AS (
  SELECT date_trunc('minute', NOW()) AS ts
)
INSERT INTO indicator_snapshots (
  symbol,
  timeframe,
  snapshot_time,
  ema7,
  ema21,
  ema55,
  ema100,
  ema200,
  atr,
  volatility_score,
  trend_slope_score
)
SELECT
  seed.symbol,
  seed.timeframe,
  clock.ts - seed.offset_value,
  seed.ema7::numeric,
  seed.ema21::numeric,
  seed.ema55::numeric,
  seed.ema100::numeric,
  seed.ema200::numeric,
  seed.atr::numeric,
  seed.volatility_score::numeric,
  seed.trend_slope_score::numeric
FROM clock
CROSS JOIN (
  VALUES
    ('BTCUSDT', '4h', INTERVAL '2 minutes', '84010.00000000', '83560.00000000', '82880.00000000', '82110.00000000', '80420.00000000', '420.00000000', '82.0000', '88.0000'),
    ('BTCUSDT', '1h', INTERVAL '2 minutes', '84230.00000000', '84020.00000000', '83680.00000000', '83210.00000000', '81980.00000000', '155.00000000', '74.0000', '76.0000'),
    ('BTCUSDT', '15m', INTERVAL '2 minutes', '84270.00000000', '84190.00000000', '83940.00000000', '83520.00000000', '82240.00000000', '88.00000000', '68.0000', '72.0000'),
    ('BTCUSDT', '5m', INTERVAL '2 minutes', '84288.00000000', '84235.00000000', '84110.00000000', '83760.00000000', '82500.00000000', '42.00000000', '61.0000', '64.0000'),
    ('ETHUSDT', '4h', INTERVAL '2 minutes', '3208.00000000', '3196.00000000', '3170.00000000', '3148.00000000', '3096.00000000', '21.00000000', '58.0000', '47.0000'),
    ('ETHUSDT', '1h', INTERVAL '2 minutes', '3198.00000000', '3199.00000000', '3192.00000000', '3178.00000000', '3124.00000000', '9.20000000', '44.0000', '31.0000'),
    ('ETHUSDT', '15m', INTERVAL '2 minutes', '3192.00000000', '3194.00000000', '3196.00000000', '3188.00000000', '3146.00000000', '4.70000000', '36.0000', '24.0000'),
    ('ETHUSDT', '5m', INTERVAL '2 minutes', '3190.00000000', '3191.00000000', '3194.00000000', '3192.00000000', '3150.00000000', '2.60000000', '33.0000', '18.0000')
) AS seed(
  symbol,
  timeframe,
  offset_value,
  ema7,
  ema21,
  ema55,
  ema100,
  ema200,
  atr,
  volatility_score,
  trend_slope_score
);

WITH clock AS (
  SELECT date_trunc('minute', NOW()) AS ts
)
INSERT INTO structure_snapshots (
  symbol,
  timeframe,
  snapshot_time,
  structure_label,
  recent_high,
  recent_low,
  breakout_status,
  fake_break_status,
  structure_health,
  support_zone_low,
  support_zone_high,
  resistance_zone_low,
  resistance_zone_high,
  distance_to_support,
  distance_to_resistance
)
SELECT
  seed.symbol,
  seed.timeframe,
  clock.ts - seed.offset_value,
  seed.structure_label,
  seed.recent_high::numeric,
  seed.recent_low::numeric,
  seed.breakout_status,
  seed.fake_break_status,
  seed.structure_health,
  seed.support_zone_low::numeric,
  seed.support_zone_high::numeric,
  seed.resistance_zone_low::numeric,
  seed.resistance_zone_high::numeric,
  seed.distance_to_support::numeric,
  seed.distance_to_resistance::numeric
FROM clock
CROSS JOIN (
  VALUES
    ('BTCUSDT', '4h', INTERVAL '2 minutes', 'trend_channel_up', '84400.00000000', '81200.00000000', 'holding_above', 'none', 'healthy', '83620.00000000', '83810.00000000', '84420.00000000', '84620.00000000', '660.00000000', '140.00000000'),
    ('BTCUSDT', '1h', INTERVAL '2 minutes', 'pullback_support', '84360.00000000', '83680.00000000', 'holding_above', 'none', 'healthy', '84120.00000000', '84210.00000000', '84410.00000000', '84510.00000000', '70.00000000', '115.00000000'),
    ('BTCUSDT', '15m', INTERVAL '2 minutes', 'pullback_support', '84310.00000000', '84080.00000000', 'holding_above', 'none', 'healthy', '84190.00000000', '84235.00000000', '84325.00000000', '84410.00000000', '45.00000000', '55.00000000'),
    ('BTCUSDT', '5m', INTERVAL '2 minutes', 'trigger_building', '84320.00000000', '84170.00000000', 'waiting_trigger', 'none', 'healthy', '84220.00000000', '84255.00000000', '84305.00000000', '84330.00000000', '40.00000000', '25.00000000'),
    ('ETHUSDT', '4h', INTERVAL '2 minutes', 'range_balanced', '3222.00000000', '3158.00000000', 'inside_range', 'none', 'neutral', '3172.00000000', '3180.00000000', '3208.00000000', '3216.00000000', '15.00000000', '17.00000000'),
    ('ETHUSDT', '1h', INTERVAL '2 minutes', 'range_balanced', '3210.00000000', '3188.00000000', 'inside_range', 'possible_fake_break', 'fragile', '3189.00000000', '3192.00000000', '3200.00000000', '3205.00000000', '3.00000000', '9.00000000'),
    ('ETHUSDT', '15m', INTERVAL '2 minutes', 'range_edge_upper', '3204.00000000', '3187.00000000', 'failed_breakout', 'fake_breakout', 'fragile', '3188.00000000', '3190.00000000', '3198.00000000', '3202.00000000', '2.00000000', '7.00000000'),
    ('ETHUSDT', '5m', INTERVAL '2 minutes', 'range_center', '3198.00000000', '3189.00000000', 'inside_range', 'none', 'neutral', '3189.00000000', '3191.00000000', '3196.00000000', '3199.00000000', '1.00000000', '5.00000000')
) AS seed(
  symbol,
  timeframe,
  offset_value,
  structure_label,
  recent_high,
  recent_low,
  breakout_status,
  fake_break_status,
  structure_health,
  support_zone_low,
  support_zone_high,
  resistance_zone_low,
  resistance_zone_high,
  distance_to_support,
  distance_to_resistance
);

WITH clock AS (
  SELECT date_trunc('minute', NOW()) AS ts
)
INSERT INTO environment_snapshots (
  symbol,
  snapshot_time,
  environment_label,
  environment_confidence,
  strategy_bias,
  trade_permission,
  no_trade_reason,
  context_4h,
  context_1h,
  context_15m,
  context_5m,
  alignment_status,
  risk_level
)
SELECT
  seed.symbol,
  clock.ts - INTERVAL '1 minute',
  seed.environment_label,
  seed.environment_confidence::numeric,
  seed.strategy_bias,
  seed.trade_permission,
  seed.no_trade_reason,
  seed.context_4h,
  seed.context_1h,
  seed.context_15m,
  seed.context_5m,
  seed.alignment_status,
  seed.risk_level
FROM clock
CROSS JOIN (
  VALUES
    ('BTCUSDT', 'uptrend_strong', '0.8600', 'trend_following', TRUE, NULL, 'uptrend_strong', 'uptrend_strong', 'pullback_in_uptrend', 'trigger_pending', 'aligned', 'low'),
    ('ETHUSDT', 'range_balanced', '0.6100', 'range_reversal', FALSE, 'Range center without clear edge.', 'neutral', 'range_balanced', 'range_edge_upper', 'no_trigger', 'partially_conflicted', 'medium')
) AS seed(
  symbol,
  environment_label,
  environment_confidence,
  strategy_bias,
  trade_permission,
  no_trade_reason,
  context_4h,
  context_1h,
  context_15m,
  context_5m,
  alignment_status,
  risk_level
);

INSERT INTO signal_candidates (
  signal_uuid,
  symbol,
  setup_type,
  direction,
  environment_label,
  context_4h,
  context_1h,
  context_15m,
  context_5m,
  alignment_status,
  trigger_status,
  invalidation_status,
  entry_zone_low,
  entry_zone_high,
  stop_loss,
  take_profit_1,
  take_profit_2,
  rr_estimate,
  rule_score,
  llm_score,
  final_score,
  confidence_level,
  position_hint,
  push_decision,
  signal_status,
  risk_flags,
  score_breakdown,
  do_reason,
  no_trade_reason,
  expires_at
)
VALUES
  (
    'demo_sig_btc_watch_001',
    'BTCUSDT',
    'trend_pullback',
    'long',
    'uptrend_strong',
    'uptrend_strong',
    'uptrend_strong',
    'pullback_in_uptrend',
    'trigger_pending',
    'aligned',
    'ready',
    'valid',
    '84220.00000000',
    '84260.00000000',
    '84080.00000000',
    '84560.00000000',
    '84780.00000000',
    '1.9000',
    '78.0000',
    '88.0000',
    '82.0000',
    'high',
    'medium',
    TRUE,
    'watching',
    '["trend_intact","pullback_orderly"]'::jsonb,
    '[{"score_item":"environment","score_value":"18.0000","max_value":"20.0000","score_source":"rule","score_reason":"4H 与 1H 顺势一致。"}]'::jsonb,
    '4H 与 1H 趋势同向，15m 回踩支撑后等待 5m 触发，属于优先关注的顺势机会。',
    NULL,
    NOW() + INTERVAL '6 hours'
  ),
  (
    'demo_sig_eth_invalidated_001',
    'ETHUSDT',
    'fake_break_reversal',
    'short',
    'range_balanced',
    'neutral',
    'range_balanced',
    'range_edge_upper',
    'no_trigger',
    'partially_conflicted',
    'not_ready',
    'invalid',
    '3194.00000000',
    '3198.00000000',
    '3206.00000000',
    '3178.00000000',
    '3169.00000000',
    '1.2000',
    '46.0000',
    NULL,
    '46.0000',
    'low',
    'light',
    FALSE,
    'invalidated',
    '["range_center","confirmation_missing"]'::jsonb,
    '[{"score_item":"risk_adjust","score_value":"6.0000","max_value":"20.0000","score_source":"rule","score_reason":"区间中部，优势不明显。"}]'::jsonb,
    NULL,
    'ETH 当前仍在区间中部，没有形成明确假突破收回，暂不建议关注。',
    NOW() + INTERVAL '2 hours'
  ),
  (
    'demo_sig_btc_tp_001',
    'BTCUSDT',
    'breakout_confirm',
    'long',
    'uptrend_strong',
    'uptrend_strong',
    'uptrend_strong',
    'trigger_pending',
    'trigger_pending',
    'aligned',
    'triggered',
    'valid',
    '84180.00000000',
    '84210.00000000',
    '83960.00000000',
    '84620.00000000',
    '84850.00000000',
    '2.3000',
    '84.0000',
    '86.0000',
    '85.0000',
    'high',
    'medium',
    TRUE,
    'tp_hit',
    '["breakout_confirmed"]'::jsonb,
    '[{"score_item":"breakout_quality","score_value":"17.0000","max_value":"20.0000","score_source":"rule","score_reason":"突破后回踩确认完成。"}]'::jsonb,
    '突破确认后顺势延续，目标位按预期到达。',
    NULL,
    NOW() - INTERVAL '2 hours'
  )
ON CONFLICT (signal_uuid) DO UPDATE
SET
  environment_label = EXCLUDED.environment_label,
  context_4h = EXCLUDED.context_4h,
  context_1h = EXCLUDED.context_1h,
  context_15m = EXCLUDED.context_15m,
  context_5m = EXCLUDED.context_5m,
  alignment_status = EXCLUDED.alignment_status,
  trigger_status = EXCLUDED.trigger_status,
  invalidation_status = EXCLUDED.invalidation_status,
  entry_zone_low = EXCLUDED.entry_zone_low,
  entry_zone_high = EXCLUDED.entry_zone_high,
  stop_loss = EXCLUDED.stop_loss,
  take_profit_1 = EXCLUDED.take_profit_1,
  take_profit_2 = EXCLUDED.take_profit_2,
  rr_estimate = EXCLUDED.rr_estimate,
  rule_score = EXCLUDED.rule_score,
  llm_score = EXCLUDED.llm_score,
  final_score = EXCLUDED.final_score,
  confidence_level = EXCLUDED.confidence_level,
  position_hint = EXCLUDED.position_hint,
  push_decision = EXCLUDED.push_decision,
  signal_status = EXCLUDED.signal_status,
  risk_flags = EXCLUDED.risk_flags,
  score_breakdown = EXCLUDED.score_breakdown,
  do_reason = EXCLUDED.do_reason,
  no_trade_reason = EXCLUDED.no_trade_reason,
  expires_at = EXCLUDED.expires_at,
  updated_at = NOW();

INSERT INTO signal_score_breakdowns (
  signal_uuid,
  score_item,
  score_value,
  max_value,
  score_source,
  score_reason
)
VALUES
  ('demo_sig_btc_watch_001', 'environment', '18.0000', '20.0000', 'rule', '4H 与 1H 顺势一致。'),
  ('demo_sig_btc_watch_001', 'structure', '16.0000', '20.0000', 'rule', '支撑带位置清晰。'),
  ('demo_sig_btc_watch_001', 'trigger', '14.0000', '20.0000', 'rule', '5m 触发仍在形成。'),
  ('demo_sig_btc_watch_001', 'risk_adjust', '15.0000', '20.0000', 'rule', '风险标记较少。'),
  ('demo_sig_eth_invalidated_001', 'risk_adjust', '6.0000', '20.0000', 'rule', '区间中部，优势不明显。'),
  ('demo_sig_btc_tp_001', 'breakout_quality', '17.0000', '20.0000', 'rule', '突破与回踩确认完成。'),
  ('demo_sig_btc_tp_001', 'environment_match', '18.0000', '20.0000', 'llm', '裁决层确认顺势环境配合。');

INSERT INTO signal_events (
  signal_uuid,
  event_type,
  from_status,
  to_status,
  event_time,
  event_payload
)
VALUES
  ('demo_sig_btc_watch_001', 'signal_created', NULL, 'created', NOW() - INTERVAL '25 minutes', '{"source":"demo_seed"}'::jsonb),
  ('demo_sig_btc_watch_001', 'signal_scored', 'created', 'scored', NOW() - INTERVAL '22 minutes', '{"rule_score":"78.0000"}'::jsonb),
  ('demo_sig_btc_watch_001', 'signal_judged', 'scored', 'judged', NOW() - INTERVAL '18 minutes', '{"llm_score":"88.0000","judge_label":"do"}'::jsonb),
  ('demo_sig_btc_watch_001', 'signal_pushed', 'judged', 'pushed', NOW() - INTERVAL '15 minutes', '{"channel":"telegram"}'::jsonb),
  ('demo_sig_btc_watch_001', 'signal_watching', 'pushed', 'watching', NOW() - INTERVAL '14 minutes', '{"note":"等待 5m 明确触发。"}'::jsonb),
  ('demo_sig_eth_invalidated_001', 'signal_invalidated', 'judged', 'invalidated', NOW() - INTERVAL '12 minutes', '{"reason":"range_center","next_observation":"等待价格回到区间边缘。"}'::jsonb),
  ('demo_sig_btc_tp_001', 'signal_entered', 'triggered', 'entered', NOW() - INTERVAL '3 hours', '{"trade_uuid":"demo_trade_btc_tp_001"}'::jsonb),
  ('demo_sig_btc_tp_001', 'signal_tp_hit', 'entered', 'tp_hit', NOW() - INTERVAL '2 hours', '{"trade_uuid":"demo_trade_btc_tp_001","rr_realized":"2.1000"}'::jsonb);

INSERT INTO alerts (
  signal_uuid,
  channel,
  alert_type,
  content_text,
  delivery_status,
  retry_count,
  max_retries,
  delivered_at
)
VALUES
  (
    'demo_sig_btc_watch_001',
    'telegram',
    'signal_card',
    'BTCUSDT 顺势回踩信号已进入观察阶段。',
    'sent',
    0,
    3,
    NOW() - INTERVAL '15 minutes'
  );

INSERT INTO trade_executions (
  trade_uuid,
  signal_uuid,
  symbol,
  direction,
  entered_at,
  entry_price,
  exited_at,
  exit_price,
  stop_loss,
  take_profit,
  result_label,
  pnl_amount,
  pnl_percent,
  rr_realized,
  executed_by_user,
  followed_plan,
  execution_notes
)
VALUES
  (
    'demo_trade_btc_tp_001',
    'demo_sig_btc_tp_001',
    'BTCUSDT',
    'long',
    NOW() - INTERVAL '3 hours',
    '84200.00000000',
    NOW() - INTERVAL '2 hours',
    '84610.00000000',
    '83960.00000000',
    '84620.00000000',
    'tp_hit',
    '410.00000000',
    '1.9400',
    '2.1000',
    TRUE,
    TRUE,
    '演示数据：手动确认入场后按计划止盈。'
  )
ON CONFLICT (trade_uuid) DO UPDATE
SET
  signal_uuid = EXCLUDED.signal_uuid,
  symbol = EXCLUDED.symbol,
  direction = EXCLUDED.direction,
  entered_at = EXCLUDED.entered_at,
  entry_price = EXCLUDED.entry_price,
  exited_at = EXCLUDED.exited_at,
  exit_price = EXCLUDED.exit_price,
  stop_loss = EXCLUDED.stop_loss,
  take_profit = EXCLUDED.take_profit,
  result_label = EXCLUDED.result_label,
  pnl_amount = EXCLUDED.pnl_amount,
  pnl_percent = EXCLUDED.pnl_percent,
  rr_realized = EXCLUDED.rr_realized,
  executed_by_user = EXCLUDED.executed_by_user,
  followed_plan = EXCLUDED.followed_plan,
  execution_notes = EXCLUDED.execution_notes,
  updated_at = NOW();

INSERT INTO trade_reviews (
  trade_uuid,
  review_time,
  execution_quality,
  outcome_quality,
  model_effectiveness,
  ai_summary,
  key_lesson,
  improvement_suggestions,
  tags,
  review_status
)
VALUES
  (
    'demo_trade_btc_tp_001',
    NOW() - INTERVAL '90 minutes',
    'good',
    'good',
    '突破确认模型在顺势环境中表现稳定。',
    '入场位置接近建议区间，止盈执行清晰，是一笔标准的顺势样例。',
    '当 4H 与 1H 完全同向时，可以优先保留 breakout_confirm 信号。',
    '后续可继续观察 15m 回踩后 5m 二次触发的样本。',
    '["demo","breakout_confirm","trend_following"]'::jsonb,
    'completed'
  );

INSERT INTO llm_runs (
  run_uuid,
  task_type,
  related_entity_type,
  related_entity_id,
  model_name,
  prompt_version,
  input_payload,
  output_payload,
  token_in,
  token_out,
  latency_ms,
  status,
  error_message
)
VALUES
  (
    'demo_llm_market_summary_btc_001',
    'market_summary',
    'symbol',
    'BTCUSDT',
    'qwen-plus',
    'demo-v1',
    '{"symbol":"BTCUSDT","mode":"demo_seed"}'::jsonb,
    '{"summary_short":"BTC 延续强势上涨趋势。"}'::jsonb,
    320,
    148,
    820,
    'success',
    NULL
  ),
  (
    'demo_llm_signal_judge_btc_001',
    'signal_judge',
    'signal',
    'demo_sig_btc_watch_001',
    'qwen-plus',
    'demo-v1',
    '{"signal_uuid":"demo_sig_btc_watch_001"}'::jsonb,
    '{"judge_label":"do","llm_score":"88.0000"}'::jsonb,
    280,
    110,
    690,
    'success',
    NULL
  )
ON CONFLICT (run_uuid) DO UPDATE
SET
  output_payload = EXCLUDED.output_payload,
  token_in = EXCLUDED.token_in,
  token_out = EXCLUDED.token_out,
  latency_ms = EXCLUDED.latency_ms,
  status = EXCLUDED.status,
  error_message = EXCLUDED.error_message;

INSERT INTO strategy_knowledge_base (
  knowledge_type,
  setup_type,
  market_condition,
  title,
  summary,
  success_pattern,
  failure_pattern,
  suggested_action,
  sample_size,
  win_rate,
  confidence_level,
  source_review_ids,
  is_active,
  superseded_by
)
VALUES
  (
    'pattern',
    'trend_pullback',
    'uptrend_strong',
    '演示知识：趋势回踩在顺势环境中的胜率更高',
    '当 4H 与 1H 保持同向上涨，15m 回踩支撑后等待 5m 触发的样本更适合优先关注。',
    '多周期一致、风险标记较少、5m 触发接近完成时，信号表现更稳定。',
    '如果 15m 已经回到区间中部，或者 5m 没有触发迹象，信号质量会快速下降。',
    '优先等待 5m 触发，且保持 RR 不低于系统阈值。',
    12,
    '0.6667',
    'high',
    '["demo_trade_btc_tp_001"]'::jsonb,
    TRUE,
    NULL
  ),
  (
    'risk',
    'fake_break_reversal',
    'range_balanced',
    '演示知识：假突破反转需要等待收回确认',
    '仅出现假突破标签不足以关注，必须看到价格重新回到关键区间内部，才值得继续跟踪。',
    '边缘位置假突破后重新收回，同时多周期不强冲突，才具备观察价值。',
    '若价格仍停留在区间中部，或 4H 与 1H 强冲突，假突破反转往往失败。',
    '优先等待回到区间边缘附近，再评估是否继续关注。',
    8,
    '0.5000',
    'medium',
    '["demo_trade_btc_tp_001"]'::jsonb,
    TRUE,
    NULL
  );

COMMIT;
