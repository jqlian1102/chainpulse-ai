import { AnalysisSummaryDto } from './analysis-summary.dto';
import { DashboardStatusDto } from './dashboard-status.dto';

export interface DashboardOverviewSignalDto {
  signal_uuid: string;
  symbol: string;
  setup_type: string;
  direction: string;
  environment_label: string | null;
  final_score: string | null;
  rule_score: string | null;
  llm_score: string | null;
  position_hint: string | null;
  signal_status: string;
  created_at: string;
}

export interface DashboardOverviewHighPrioritySignalDto {
  signal_uuid: string;
  symbol: string;
  setup_type: string;
  direction: string;
  final_score: string | null;
  signal_status: string;
}

export interface DashboardOverviewSymbolDto {
  symbol: string;
  base_asset: string;
  quote_asset: string;
  market_type: string;
  is_active: boolean;
}

export interface DashboardOverviewEnvironmentDto {
  symbol: string;
  snapshot_time: string;
  environment_label: string;
  environment_confidence: string | null;
  strategy_bias: string | null;
  trade_permission: boolean;
  no_trade_reason: string | null;
  context_4h: string | null;
  context_1h: string | null;
  context_15m: string | null;
  context_5m: string | null;
  alignment_status: string | null;
  risk_level: string | null;
}

export interface DashboardOverviewPendingSymbolDto {
  symbol: string;
  reason: string;
}

export interface DashboardDataSourceDiagnosticsDto {
  status: string;
  mode: string;
  ws_connected: boolean;
  paused_signal_generation: boolean;
  last_ws_data_time: string | null;
  last_market_data_time: string | null;
  last_rest_poll_time: string | null;
  reconnect_count: number;
  last_ws_error: string | null;
  last_ws_error_time: string | null;
  last_rest_error: string | null;
  last_rest_error_time: string | null;
  last_backfill_reason: string | null;
  last_backfill_time: string | null;
  last_backfill_symbol: string | null;
  last_backfill_timeframe: string | null;
  last_backfill_missing: number | null;
  last_backfill_limit: number | null;
  freshness_seconds: number | null;
  current_action: string;
}

export interface DashboardOverviewDto {
  active_symbols: DashboardOverviewSymbolDto[];
  environments: DashboardOverviewEnvironmentDto[];
  summaries: Array<{ symbol: string; summary: AnalysisSummaryDto }>;
  pending_symbols: DashboardOverviewPendingSymbolDto[];
  status: DashboardStatusDto;
  diagnostics: {
    data_source: DashboardDataSourceDiagnosticsDto | null;
  };
  high_priority_signals: DashboardOverviewHighPrioritySignalDto[];
  signals: DashboardOverviewSignalDto[];
  active_signal_count: number;
  pushed_signal_count: number;
}

export interface SymbolOverviewDto {
  symbol: DashboardOverviewSymbolDto | null;
  summary: AnalysisSummaryDto | null;
  environment: DashboardOverviewEnvironmentDto | null;
  diagnostics: DashboardDataSourceDiagnosticsDto | null;
  latest_price_5m: {
    price: string;
    candle_time: string;
  } | null;
  candles: Array<{
    symbol: string;
    timeframe: string;
    candle_time: string;
    open: string;
    high: string;
    low: string;
    close: string;
    volume: string;
    source: string;
  }>;
  active_timeframes: string[];
  indicators: Record<
    string,
    {
      symbol: string;
      timeframe: string;
      snapshot_time: string;
      ema7: string | null;
      ema21: string | null;
      ema55: string | null;
      ema100: string | null;
      ema200: string | null;
      atr: string | null;
      volatility_score: string | null;
      trend_slope_score: string | null;
    }
  >;
  structures: Record<
    string,
    {
      symbol: string;
      timeframe: string;
      snapshot_time: string;
      structure_label: string | null;
      recent_high: string | null;
      recent_low: string | null;
      breakout_status: string | null;
      fake_break_status: string | null;
      structure_health: string | null;
      support_zone_low: string | null;
      support_zone_high: string | null;
      resistance_zone_low: string | null;
      resistance_zone_high: string | null;
      distance_to_support: string | null;
      distance_to_resistance: string | null;
    }
  >;
  signals: DashboardOverviewDto['signals'];
  state:
    | 'ready'
    | 'snapshot_pending'
    | 'symbol_inactive'
    | 'data_delayed';
  state_reason: string | null;
}
