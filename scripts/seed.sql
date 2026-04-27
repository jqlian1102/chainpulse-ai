INSERT INTO symbols (symbol, base_asset, quote_asset, market_type, is_active)
VALUES
  ('BTCUSDT', 'BTC', 'USDT', 'perp', TRUE),
  ('ETHUSDT', 'ETH', 'USDT', 'perp', TRUE)
ON CONFLICT (symbol) DO NOTHING;

INSERT INTO system_settings (key, value, description)
VALUES
  ('score_threshold_push', '65'::jsonb, '信号推送最低分数'),
  ('min_rr', '1.5'::jsonb, '最低风险收益比'),
  ('signal_expire_hours', '4'::jsonb, '信号有效时间窗口（小时）'),
  ('llm_enabled', 'true'::jsonb, '是否启用 LLM'),
  ('telegram_enabled', 'true'::jsonb, '是否启用 Telegram 推送'),
  ('active_symbols', '["BTCUSDT","ETHUSDT"]'::jsonb, '激活标的列表'),
  ('active_timeframes', '["4h","1h","15m","5m"]'::jsonb, '激活周期列表'),
  ('llm_primary_model', '"claude-haiku-4-5-20251001"'::jsonb, '主 LLM 模型'),
  ('llm_backup_model', '"gpt-4o-mini"'::jsonb, '备用 LLM 模型')
ON CONFLICT (key) DO NOTHING;

INSERT INTO market_candles (symbol, timeframe, candle_time, open, high, low, close, volume, source)
VALUES
  ('BTCUSDT', '15m', '2026-04-08T00:00:00Z', 84120.00000000, 84260.00000000, 84080.00000000, 84210.00000000, 1200.12000000, 'seed'),
  ('BTCUSDT', '15m', '2026-04-08T00:15:00Z', 84210.00000000, 84320.00000000, 84180.00000000, 84295.50000000, 1188.45000000, 'seed'),
  ('BTCUSDT', '1h', '2026-04-08T00:00:00Z', 83880.00000000, 84350.00000000, 83760.00000000, 84295.50000000, 4522.78000000, 'seed'),
  ('ETHUSDT', '15m', '2026-04-08T00:00:00Z', 1688.00000000, 1694.20000000, 1685.60000000, 1692.40000000, 2840.11000000, 'seed'),
  ('ETHUSDT', '15m', '2026-04-08T00:15:00Z', 1692.40000000, 1698.00000000, 1690.80000000, 1696.10000000, 3011.24000000, 'seed'),
  ('ETHUSDT', '1h', '2026-04-08T00:00:00Z', 1679.00000000, 1698.00000000, 1674.80000000, 1696.10000000, 8944.30000000, 'seed')
ON CONFLICT (symbol, timeframe, candle_time) DO NOTHING;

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
VALUES
  ('BTCUSDT', '1h', '2026-04-08T00:00:00Z', 84180.00000000, 84010.00000000, 83680.00000000, 83240.00000000, 82550.00000000, 315.25000000, 72.5000, 78.2000),
  ('BTCUSDT', '15m', '2026-04-08T00:15:00Z', 84270.00000000, 84150.00000000, 83990.00000000, 83720.00000000, 83040.00000000, 118.40000000, 64.1000, 70.3000),
  ('ETHUSDT', '1h', '2026-04-08T00:00:00Z', 1692.00000000, 1686.00000000, 1674.00000000, 1662.00000000, 1638.00000000, 12.80000000, 59.4000, 62.0000),
  ('ETHUSDT', '15m', '2026-04-08T00:15:00Z', 1695.50000000, 1691.00000000, 1684.80000000, 1678.40000000, 1660.90000000, 5.10000000, 55.6000, 58.7000)
ON CONFLICT (symbol, timeframe, snapshot_time) DO NOTHING;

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
VALUES
  ('BTCUSDT', '15m', '2026-04-08T00:15:00Z', 'pullback_in_uptrend', 84320.00000000, 84080.00000000, 'breakout_pending', 'fake_breakdown', 'healthy', 84120.00000000, 84180.00000000, 84310.00000000, 84380.00000000, 115.50000000, 84.50000000),
  ('BTCUSDT', '1h', '2026-04-08T00:00:00Z', 'uptrend_strong', 84350.00000000, 83760.00000000, 'breakout_confirmed', 'fake_breakdown', 'healthy', 83920.00000000, 84020.00000000, 84400.00000000, 84550.00000000, 275.50000000, 104.50000000),
  ('ETHUSDT', '15m', '2026-04-08T00:15:00Z', 'range_edge_upper', 1698.00000000, 1685.60000000, 'breakout_pending', 'fake_breakout', 'warning', 1688.00000000, 1691.00000000, 1697.00000000, 1700.00000000, 5.10000000, 1.90000000)
ON CONFLICT (symbol, timeframe, snapshot_time) DO NOTHING;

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
VALUES
  ('BTCUSDT', '2026-04-08T00:15:00Z', 'uptrend_strong', 82.4000, 'long', TRUE, NULL, 'uptrend_strong', 'uptrend_strong', 'pullback_in_uptrend', 'trigger_pending', 'mostly_aligned', 'low'),
  ('ETHUSDT', '2026-04-08T00:15:00Z', 'range_balanced', 63.2000, 'neutral', FALSE, 'Range center without clear edge.', 'neutral', 'range_balanced', 'range_edge_upper', 'no_trigger', 'partially_conflicted', 'medium')
ON CONFLICT (symbol, snapshot_time) DO NOTHING;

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
    'sig_btc_20260408_001',
    'BTCUSDT',
    'trend_pullback',
    'long',
    'uptrend_strong',
    'uptrend_strong',
    'uptrend_strong',
    'pullback_in_uptrend',
    'trigger_pending',
    'mostly_aligned',
    'trigger_pending',
    'support_loss',
    84160.00000000,
    84210.00000000,
    83960.00000000,
    84520.00000000,
    84880.00000000,
    1.8000,
    74.0000,
    NULL,
    74.0000,
    'high',
    'medium',
    TRUE,
    'watching',
    '["trend_intact","support_retest"]'::jsonb,
    '{"location": 16, "structure": 15, "trend": 17, "risk_reward": 14, "trigger_quality": 12}'::jsonb,
    '1H and 15m remain aligned, with price retesting support inside an active uptrend.',
    NULL,
    '2026-04-08T04:15:00Z'
  ),
  (
    'sig_eth_20260408_001',
    'ETHUSDT',
    'trend_pullback',
    'long',
    'range_balanced',
    'neutral',
    'range_balanced',
    'range_edge_upper',
    'no_trigger',
    'partially_conflicted',
    'no_trigger',
    'range_break',
    1690.00000000,
    1692.50000000,
    1684.00000000,
    1700.00000000,
    1706.00000000,
    1.2000,
    48.0000,
    NULL,
    48.0000,
    'low',
    'light',
    FALSE,
    'invalidated',
    '["mid_range","rr_too_low"]'::jsonb,
    '{"location": 8, "structure": 10, "trend": 8, "risk_reward": 10, "trigger_quality": 12}'::jsonb,
    NULL,
    'Range conditions and risk-reward do not support a high-quality entry.',
    '2026-04-08T02:15:00Z'
  )
ON CONFLICT (signal_uuid) DO NOTHING;

INSERT INTO signal_score_breakdowns (
  signal_uuid,
  score_item,
  score_value,
  max_value,
  score_source,
  score_reason
)
VALUES
  ('sig_btc_20260408_001', 'location', 16.0000, 20.0000, 'rule', 'Entry zone overlaps with support retest.'),
  ('sig_btc_20260408_001', 'structure', 15.0000, 20.0000, 'rule', 'Higher timeframe structure remains supportive.'),
  ('sig_btc_20260408_001', 'trend', 17.0000, 20.0000, 'rule', 'EMA ordering remains constructive.'),
  ('sig_btc_20260408_001', 'risk_reward', 14.0000, 20.0000, 'rule', 'Estimated RR remains above minimum threshold.'),
  ('sig_btc_20260408_001', 'trigger_quality', 12.0000, 20.0000, 'rule', 'Waiting on lower-timeframe confirmation.'),
  ('sig_eth_20260408_001', 'risk_reward', 10.0000, 20.0000, 'rule', 'Estimated RR is below the required threshold.')
ON CONFLICT DO NOTHING;

INSERT INTO signal_events (
  signal_uuid,
  event_type,
  from_status,
  to_status,
  event_time,
  event_payload
)
VALUES
  ('sig_btc_20260408_001', 'signal_created', NULL, 'created', '2026-04-08T00:16:00Z', '{"setup_type":"trend_pullback"}'::jsonb),
  ('sig_btc_20260408_001', 'signal_scored', 'created', 'scored', '2026-04-08T00:17:00Z', '{"rule_score":74}'::jsonb),
  ('sig_btc_20260408_001', 'signal_pushed', 'judged', 'pushed', '2026-04-08T00:18:00Z', '{"channel":"web"}'::jsonb),
  ('sig_btc_20260408_001', 'signal_watching', 'pushed', 'watching', '2026-04-08T00:19:00Z', '{"trigger_status":"trigger_pending"}'::jsonb),
  ('sig_eth_20260408_001', 'signal_invalidated', 'scored', 'invalidated', '2026-04-08T00:20:00Z', '{"reason":"rr_too_low"}'::jsonb)
ON CONFLICT DO NOTHING;
