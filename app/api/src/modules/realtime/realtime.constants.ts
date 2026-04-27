export const REALTIME_EVENT_CHANNEL = 'chainpulse-ai:realtime-events';

export type RealtimeEventType =
  | 'signal.status_changed'
  | 'trade.updated'
  | 'analysis.environment_changed';

export interface SignalStatusChangedPayload {
  signal_uuid: string;
  from_status: string | null;
  to_status: string;
  timestamp: string;
}

export interface TradeUpdatedPayload {
  trade_uuid: string;
  result_label: string;
  pnl_percent: string | null;
}

export interface EnvironmentChangedPayload {
  symbol: string;
  old_label: string | null;
  new_label: string;
  timestamp: string;
}

export interface RealtimeEnvelope<TPayload = unknown> {
  type: RealtimeEventType;
  payload: TPayload;
}
