export interface TradeDetailDto {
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
