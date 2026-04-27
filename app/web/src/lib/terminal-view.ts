export interface TerminalViewSignal {
  signal_uuid: string;
  setup_type: string;
}

export interface TerminalOverlayLevel {
  id: string;
  kind: 'entry' | 'stop' | 'target' | 'support' | 'resistance';
  label: string;
  low: string | null;
  high: string | null;
}

export interface TerminalOverlayVisibility {
  signals: boolean;
  structure: boolean;
  context: boolean;
}

export function pickPrimaryTerminalSignal<T extends TerminalViewSignal>(
  signals: readonly T[],
  strategy: string,
): T | null {
  if (signals.length === 0) {
    return null;
  }

  if (strategy === 'all') {
    return signals[0] ?? null;
  }

  return signals.find((item) => item.setup_type === strategy) ?? signals[0] ?? null;
}

export function buildTerminalOverlaySummary(
  levels: readonly TerminalOverlayLevel[],
  visibility: TerminalOverlayVisibility,
): {
  visibleLevels: TerminalOverlayLevel[];
  signalCount: number;
  structureCount: number;
} {
  return {
    visibleLevels: levels.filter((item) => {
      if (['entry', 'stop', 'target'].includes(item.kind)) {
        return visibility.signals;
      }

      return visibility.structure;
    }),
    signalCount: levels.filter((item) => ['entry', 'stop', 'target'].includes(item.kind)).length,
    structureCount: levels.filter((item) =>
      ['support', 'resistance'].includes(item.kind),
    ).length,
  };
}

export function resolveTradingViewInterval(timeframe: string): string {
  const mapping: Record<string, string> = {
    '4h': '240',
    '1h': '60',
    '15m': '15',
    '5m': '5',
  };

  return mapping[timeframe] ?? '15';
}

export function resolveTradingViewSymbol(input: {
  symbol: string;
  market_type?: string | null;
}): string {
  if (input.market_type === 'perp') {
    return `BINANCE:${input.symbol}.P`;
  }

  return `BINANCE:${input.symbol}`;
}

export function buildTradingViewWidgetOptions(input: {
  symbol: string;
  interval: string;
  containerId: string;
}): Record<string, unknown> {
  return {
    autosize: false,
    width: '100%',
    height: 720,
    symbol: input.symbol,
    interval: input.interval,
    timezone: 'Asia/Shanghai',
    theme: 'dark',
    style: '1',
    locale: 'zh_CN',
    withdateranges: true,
    enable_publishing: false,
    allow_symbol_change: false,
    container_id: input.containerId,
    hide_side_toolbar: false,
    save_image: false,
    studies_overrides: {},
  };
}
