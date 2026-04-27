import { IsIn, IsOptional, IsString } from 'class-validator';

import {
  DashboardOverviewEnvironmentDto,
  DashboardOverviewSignalDto,
  DashboardOverviewSymbolDto,
} from './dashboard-overview.dto';

export class TerminalSnapshotQueryDto {
  @IsString()
  symbol!: string;

  @IsOptional()
  @IsString()
  @IsIn(['4h', '1h', '15m', '5m'])
  timeframe?: string;

  @IsOptional()
  @IsString()
  @IsIn(['all', 'trend_pullback', 'breakout_confirm', 'fake_break_reversal'])
  strategy?: string;
}

export interface TerminalStrategyOptionDto {
  key: string;
  label: string;
  signal_count: number;
  enabled: boolean;
}

export interface TerminalOverlayLevelDto {
  id: string;
  label: string;
  kind: 'entry' | 'stop' | 'target' | 'support' | 'resistance';
  low: string | null;
  high: string | null;
}

export interface TerminalOverlayDto {
  levels: TerminalOverlayLevelDto[];
  visibility_defaults: {
    signals: boolean;
    structure: boolean;
    context: boolean;
  };
}

export interface TerminalSignalDto extends DashboardOverviewSignalDto {
  entry_zone_low: string | null;
  entry_zone_high: string | null;
  stop_loss: string | null;
  take_profit_1: string | null;
  take_profit_2: string | null;
}

export interface TerminalSnapshotDto {
  symbol: DashboardOverviewSymbolDto;
  available_symbols: DashboardOverviewSymbolDto[];
  selected_timeframe: string;
  available_timeframes: string[];
  active_strategy: string;
  strategies: TerminalStrategyOptionDto[];
  environment: DashboardOverviewEnvironmentDto | null;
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
  active_signals: TerminalSignalDto[];
  overlay: TerminalOverlayDto;
}
