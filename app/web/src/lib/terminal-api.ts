export interface TerminalSnapshotParams {
  symbol: string;
  timeframe?: string;
  strategy?: string;
}

export function buildTerminalSnapshotParams(
  params: TerminalSnapshotParams,
): Record<string, string> {
  const next: Record<string, string> = {
    symbol: params.symbol,
  };

  if (params.timeframe) {
    next.timeframe = params.timeframe;
  }

  if (params.strategy) {
    next.strategy = params.strategy;
  }

  return next;
}

export function buildTerminalSnapshotCacheKey(params: TerminalSnapshotParams): string {
  const serialized = Object.entries(buildTerminalSnapshotParams(params))
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([key, value]) => `${key}=${value}`)
    .join('&');

  return serialized.length > 0 ? `analysis:terminal:${serialized}` : 'analysis:terminal';
}
