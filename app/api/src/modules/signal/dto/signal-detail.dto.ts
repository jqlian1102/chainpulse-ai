export interface SignalDetailDto {
  signal_uuid: string;
  symbol: string;
  setup_type: string;
  direction: string;
  environment_label: string | null;
  context_4h: string | null;
  context_1h: string | null;
  context_15m: string | null;
  context_5m: string | null;
  alignment_status: string | null;
  entry_zone_low: string | null;
  entry_zone_high: string | null;
  stop_loss: string | null;
  take_profit_1: string | null;
  take_profit_2: string | null;
  rr_estimate: string | null;
  rule_score: string | null;
  llm_score: string | null;
  final_score: string | null;
  position_hint: string | null;
  signal_status: string;
  risk_flags: unknown;
  score_breakdown: Array<{
    score_item: string;
    score_value: string;
    max_value: string;
    score_source: string;
    score_reason: string | null;
  }>;
  do_reason: string | null;
  no_trade_reason: string | null;
}
