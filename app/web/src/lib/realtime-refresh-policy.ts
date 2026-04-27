export type RealtimeRefreshScope =
  | 'dashboard'
  | 'signals'
  | 'diagnostics'
  | 'symbol-detail';

export type RealtimeRefreshEvent =
  | 'signal.status_changed'
  | 'trade.updated'
  | 'analysis.environment_changed';

interface RealtimeRefreshOptions {
  activeSymbol?: string;
  eventSymbol?: string | null;
}

export function shouldRefreshForRealtimeEvent(
  scope: RealtimeRefreshScope,
  _event: RealtimeRefreshEvent,
  _options?: RealtimeRefreshOptions,
): boolean {
  void _event;
  void _options;

  if (scope === 'dashboard') {
    return true;
  }
  return false;
}
