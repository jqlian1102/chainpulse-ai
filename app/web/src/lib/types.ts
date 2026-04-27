export interface ApiEnvelope<T> {
  code: number;
  message: string;
  data: T;
}

export interface EnvironmentSnapshot {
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

export interface IndicatorSnapshot {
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

export interface StructureSnapshot {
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

export interface MarketCandle {
  symbol: string;
  timeframe: string;
  candle_time: string;
  open: string;
  high: string;
  low: string;
  close: string;
  volume: string;
  source: string;
}

export interface AnalysisSummary {
  summary_short: string;
  summary_long: string;
  strategy_hint: string;
  risk_note: string;
  tradable_summary: string;
}

export interface DashboardStatusItem {
  status: string;
  detail: string;
  checked_at: string;
}

export interface DashboardStatus {
  data_source: DashboardStatusItem;
  analysis: DashboardStatusItem;
  llm: DashboardStatusItem;
  alert: DashboardStatusItem;
}

export interface DataSourceDiagnostics {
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

export interface DashboardOverview {
  active_symbols: SymbolOption[];
  environments: EnvironmentSnapshot[];
  summaries: Array<{ symbol: string; summary: AnalysisSummary }>;
  pending_symbols: Array<{ symbol: string; reason: string }>;
  status: DashboardStatus;
  diagnostics: {
    data_source: DataSourceDiagnostics | null;
  };
  high_priority_signals: HighPrioritySignal[];
  signals: SignalCandidate[];
  active_signal_count: number;
  pushed_signal_count: number;
}

export interface SymbolOverview {
  symbol: SymbolOption | null;
  summary: AnalysisSummary | null;
  environment: EnvironmentSnapshot | null;
  diagnostics: DataSourceDiagnostics | null;
  latest_price_5m: {
    price: string;
    candle_time: string;
  } | null;
  candles: MarketCandle[];
  active_timeframes: string[];
  indicators: Record<string, IndicatorSnapshot>;
  structures: Record<string, StructureSnapshot>;
  signals: SignalCandidate[];
  state: 'ready' | 'snapshot_pending' | 'symbol_inactive' | 'data_delayed';
  state_reason: string | null;
}

export interface SymbolOption {
  symbol: string;
  base_asset: string;
  quote_asset: string;
  market_type: string;
  is_active: boolean;
}

export interface SignalCandidate {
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
  created_at?: string;
}

export interface TerminalStrategyOption {
  key: string;
  label: string;
  signal_count: number;
  enabled: boolean;
}

export interface TerminalOverlayLevel {
  id: string;
  label: string;
  kind: 'entry' | 'stop' | 'target' | 'support' | 'resistance';
  low: string | null;
  high: string | null;
}

export interface TerminalOverlayVisibility {
  signals: boolean;
  structure: boolean;
  context: boolean;
}

export interface TerminalSignal extends SignalCandidate {
  entry_zone_low: string | null;
  entry_zone_high: string | null;
  stop_loss: string | null;
  take_profit_1: string | null;
  take_profit_2: string | null;
}

export interface TerminalSnapshot {
  symbol: SymbolOption;
  available_symbols: SymbolOption[];
  selected_timeframe: string;
  available_timeframes: string[];
  active_strategy: string;
  strategies: TerminalStrategyOption[];
  environment: EnvironmentSnapshot | null;
  indicators: Record<string, IndicatorSnapshot>;
  structures: Record<string, StructureSnapshot>;
  candles: MarketCandle[];
  active_signals: TerminalSignal[];
  overlay: {
    levels: TerminalOverlayLevel[];
    visibility_defaults: TerminalOverlayVisibility;
  };
}

export interface PaginatedSignals {
  list: SignalCandidate[];
  pagination: {
    page: number;
    page_size: number;
    total: number;
  };
}

export interface SignalCenterOverview {
  active_symbols: SymbolOption[];
  signals: PaginatedSignals;
  high_priority_signals: HighPrioritySignal[];
}

export type JobExecutionStatus = 'queued' | 'running' | 'success' | 'failed';

export interface RecalculateSignalJob {
  job_id: string;
  status: JobExecutionStatus;
}

export interface JobStatusSnapshot {
  job_id: string;
  status: JobExecutionStatus;
  started_at: string | null;
  finished_at: string | null;
  failed_reason?: string | null;
  result?: {
    symbol: string | null;
    timeframe: string | null;
    accepted: boolean | null;
    pipeline_stage: string | null;
    has_candidate: boolean;
    signal_uuid: string | null;
    setup_type: string | null;
    final_score: string | null;
    environment_label: string | null;
  } | null;
}

export interface HighPrioritySignal {
  signal_uuid: string;
  symbol: string;
  setup_type: string;
  direction: string;
  final_score: string | null;
  signal_status: string;
}

export interface SignalScoreBreakdownItem {
  score_item: string;
  score_value: string;
  max_value: string;
  score_source: string;
  score_reason: string | null;
}

export interface SignalDetail {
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
  risk_flags: string[] | null;
  score_breakdown: SignalScoreBreakdownItem[];
  do_reason: string | null;
  no_trade_reason: string | null;
}

export interface SignalEvent {
  id: string;
  signal_uuid: string;
  event_type: string;
  from_status: string | null;
  to_status: string | null;
  event_time: string;
  event_payload: unknown;
  created_at: string;
}

export interface SkipSignalResult {
  signal_uuid: string;
  signal_status: string;
}

export interface TradeRecord {
  trade_uuid: string;
  signal_uuid: string | null;
  symbol: string;
  direction: string;
  entered_at: string | null;
  entry_price: string | null;
  exited_at: string | null;
  exit_price: string | null;
  stop_loss: string | null;
  take_profit: string | null;
  result_label: string | null;
  pnl_amount: string | null;
  pnl_percent: string | null;
  rr_realized: string | null;
  executed_by_user: boolean;
  followed_plan: boolean | null;
  execution_notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface TradeExecutionPlan {
  signal_uuid: string;
  symbol: string;
  direction: string;
  can_execute: boolean;
  execution_mode: 'manual_confirm';
  blockers: string[];
  warnings: string[];
  recommended_position_hint: string | null;
  entry_zone_low: string | null;
  entry_zone_high: string | null;
  suggested_entry_price: string | null;
  stop_loss: string | null;
  take_profit: string | null;
  rr_estimate: string | null;
  expires_at: string | null;
}

export interface PaginatedTrades {
  list: TradeRecord[];
  pagination: {
    page: number;
    page_size: number;
    total: number;
  };
}

export interface ReviewJobSnapshot {
  job_id: string;
  status: JobExecutionStatus;
}

export interface TradeReview {
  trade_uuid: string;
  review_time: string;
  execution_quality: string | null;
  outcome_quality: string | null;
  model_effectiveness: string | null;
  review_summary: string | null;
  key_lesson: string | null;
  next_time_suggestion: string | null;
  tags: string[];
  review_status: string;
  created_at: string;
}

export interface PeriodReviewSummary {
  overview: string;
  strongest_edge: string;
  weakest_edge: string;
}

export interface PeriodReview {
  review_type: 'weekly' | 'monthly';
  period_start: string;
  period_end: string;
  total_trades: number;
  win_rate: string | null;
  avg_rr: string | null;
  best_setup_type: string | null;
  worst_setup_type: string | null;
  summary: PeriodReviewSummary;
  high_risk_patterns: string[];
  execution_biases: string[];
  review_status: string;
  created_at: string;
}

export interface KnowledgeEntry {
  id: string;
  knowledge_type: string;
  setup_type: string | null;
  market_condition: string | null;
  title: string;
  summary: string;
  success_pattern: string | null;
  failure_pattern: string | null;
  suggested_action: string | null;
  sample_size: number;
  win_rate: string | null;
  confidence_level: string | null;
  source_review_ids: string[];
  is_active: boolean;
  superseded_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface PaginatedKnowledge {
  list: KnowledgeEntry[];
  pagination: {
    page: number;
    page_size: number;
    total: number;
  };
}

export interface ReviewCenterOverview {
  trades: PaginatedTrades;
  period_reviews: {
    weekly: PeriodReview;
    monthly: PeriodReview;
  };
  knowledge: PaginatedKnowledge;
}

export interface SystemSettings {
  active_symbols: string[];
  active_timeframes: string[];
  min_rr: number;
  score_threshold_push: number;
  signal_expire_hours: number;
  telegram_enabled: boolean;
  llm_enabled: boolean;
  llm_primary_model: string;
  llm_backup_model: string;
}

export interface ChatToolCallItem {
  id: string;
  name: string;
  arguments: Record<string, unknown>;
  success?: boolean;
  error?: string | null;
  snapshot_time?: string | null;
}

export interface ChatToolStatusItem {
  tool_name: string;
  status: 'running' | 'success' | 'error';
  arguments?: Record<string, unknown>;
  latency_ms?: number;
  summary?: string;
}

export interface ChatSessionItem {
  session_id: string;
  default_symbol: 'BTCUSDT' | 'ETHUSDT';
  title: string | null;
  message_count: number;
  last_message_at: string | null;
  updated_at: string;
  is_draft?: boolean;
}

export interface ChatMessageItem {
  message_id: string;
  client_message_id: string | null;
  role: 'user' | 'assistant';
  content: string | null;
  tool_calls: ChatToolCallItem[] | null;
  tools_called: string[];
  md_skills_used: string[];
  md_refs_loaded: string[];
  created_at: string;
  metadata: Record<string, unknown> | null;
  status?: 'pending' | 'streaming' | 'error' | 'done';
  tool_statuses?: ChatToolStatusItem[];
}

export interface PaginatedChatSessions {
  list: ChatSessionItem[];
  pagination: {
    page: number;
    page_size: number;
    total: number;
  };
}

export interface PaginatedChatMessages {
  list: ChatMessageItem[];
  next_cursor: string | null;
}

export interface ChatCapabilities {
  tools: Array<{
    name: string;
    description: string;
    parameters: Record<string, unknown>;
  }>;
  skills: Array<{
    name: string;
    display_name: string;
    references: string[];
  }>;
}

export interface SendChatMessageResult {
  session_id: string;
  message_id: string;
  reply: string;
  tools_called: string[];
  md_skills_used: string[];
  md_refs_loaded: string[];
  data_timestamp: string | null;
  idempotent_replay?: boolean;
}

export type ChatSseEvent =
  | { type: 'session_created'; data: { session_id: string } }
  | { type: 'session_updated'; data: { session_id: string; title: string | null } }
  | { type: 'md_skill_loaded'; data: { skill_name: string; refs: string[] } }
  | {
      type: 'tool_call';
      data: { tool_name: string; arguments: Record<string, unknown> };
    }
  | {
      type: 'tool_result';
      data: {
        tool_name: string;
        status: 'success' | 'error';
        latency_ms: number;
        summary: string;
      };
    }
  | { type: 'token'; data: { content: string } }
  | {
      type: 'done';
      data: {
        message_id: string;
        tools_called: string[];
        usage: { token_in: number; token_out: number };
        idempotent_replay?: boolean;
      };
    }
  | {
      type: 'error';
      data: { code: string; message: string; partial_content?: string };
    }
  | {
      type: 'replayed_message';
      data: {
        message_id: string;
        reply: string;
        tools_called: string[];
        idempotent_replay: true;
      };
    }
  | { type: 'heartbeat'; data: Record<string, never> };
