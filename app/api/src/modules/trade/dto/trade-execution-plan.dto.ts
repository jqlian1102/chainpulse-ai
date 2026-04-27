export interface TradeExecutionPlanDto {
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
