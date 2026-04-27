'use client';

import { useEffect, useEffectEvent, useState } from 'react';

import { fetchDashboardOverview, fetchSymbolOverview } from '@/lib/api';
import {
  formatAnalysisViewState,
  formatAnalysisViewStateAction,
  formatBusinessText,
  formatDashboardRuntimeStatus,
  formatDateTimeLabel,
} from '@/lib/labels';
import { DashboardOverview, SymbolOverview } from '@/lib/types';

interface DiagnosticsState {
  overview: DashboardOverview | null;
  symbols: Record<string, SymbolOverview>;
  loading: boolean;
  error: string | null;
}

export function DiagnosticsClient(): React.JSX.Element {
  const [state, setState] = useState<DiagnosticsState>({
    overview: null,
    symbols: {},
    loading: true,
    error: null,
  });

  const loadDiagnostics = useEffectEvent(async (fresh = false): Promise<void> => {
    const overview = await fetchDashboardOverview({ fresh });
    const activeSymbols = overview.active_symbols
      .map((item) => item.symbol)
      .filter((item) => item === 'BTCUSDT' || item === 'ETHUSDT');

    const symbolPayloads = await Promise.all(
      activeSymbols.map(async (symbol) => [
        symbol,
        await fetchSymbolOverview(symbol, { fresh }),
      ] as const),
    );

    setState({
      overview,
      symbols: Object.fromEntries(symbolPayloads),
      loading: false,
      error: null,
    });
  });

  useEffect(() => {
    let cancelled = false;

    async function load(): Promise<void> {
      try {
        await loadDiagnostics();
      } catch (error) {
        if (!cancelled) {
          setState((current) => ({
            ...current,
            loading: false,
            error: error instanceof Error ? error.message : '加载运行诊断失败。',
          }));
        }
      }
    }

    void load();

    return () => {
      cancelled = true;
    };
  }, []);

  if (state.loading) {
    return (
      <section className="rounded-[28px] border border-[var(--line)] bg-[var(--panel)] px-6 py-14 text-center text-[var(--muted)]">
        正在加载运行诊断...
      </section>
    );
  }

  if (state.error || !state.overview) {
    return (
      <section className="rounded-[28px] border border-rose-400/20 bg-rose-400/10 px-6 py-10 text-sm text-rose-100">
        {state.error ?? '当前无法获取运行诊断。'}
      </section>
    );
  }

  const diagnostics = state.overview.diagnostics.data_source;

  return (
    <section className="space-y-6">
      <div className="rounded-[28px] border border-[var(--line)] bg-[var(--panel)] p-5">
        <p className="text-xs uppercase tracking-[0.3em] text-[var(--muted)]">运行诊断</p>
        <h2 className="mt-2 text-3xl font-semibold">数据源、快照与当前链路状态</h2>
        <p className="mt-2 max-w-3xl text-sm text-[var(--muted)]">
          用于确认 analysis 当前是走 WebSocket 还是 REST 轮询、是否存在最近错误，以及 BTC / ETH 当前是正常、待初始化还是延迟状态。
        </p>
      </div>

      {diagnostics ? (
        <section className="rounded-[28px] border border-[var(--line)] bg-[var(--panel)] p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs uppercase tracking-[0.3em] text-[var(--muted)]">数据源</p>
              <h3 className="mt-2 text-2xl font-semibold">行情链路总览</h3>
            </div>
            <span className="rounded-full border border-[var(--line)] px-3 py-1 text-xs uppercase tracking-[0.16em] text-[var(--muted)]">
              {formatDashboardRuntimeStatus(diagnostics.status)}
            </span>
          </div>
          <div className="mt-5 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            <DiagMetric label="模式" value={diagnostics.mode === 'ws' ? 'WebSocket' : 'REST 轮询'} />
            <DiagMetric label="WS 状态" value={diagnostics.ws_connected ? '已连接' : '未连接'} />
            <DiagMetric label="最新 WS 数据" value={formatDateTimeLabel(diagnostics.last_ws_data_time)} />
            <DiagMetric label="最新行情数据" value={formatDateTimeLabel(diagnostics.last_market_data_time)} />
            <DiagMetric label="最近 REST 轮询" value={formatDateTimeLabel(diagnostics.last_rest_poll_time)} />
            <DiagMetric label="重连次数" value={String(diagnostics.reconnect_count)} />
            <DiagMetric label="WS 最近错误" value={diagnostics.last_ws_error ?? '暂无'} subtle={diagnostics.last_ws_error === null} />
            <DiagMetric label="REST 最近错误" value={diagnostics.last_rest_error ?? '暂无'} subtle={diagnostics.last_rest_error === null} />
          </div>
          <p className="mt-5 rounded-[20px] border border-[var(--line)] bg-[var(--panel-strong)] px-4 py-4 text-sm leading-6 text-[var(--muted)]">
            {formatBusinessText(diagnostics.current_action)}
          </p>
        </section>
      ) : null}

      <section className="space-y-3">
        <div>
          <p className="text-xs uppercase tracking-[0.3em] text-[var(--muted)]">标的状态</p>
          <h3 className="mt-2 text-2xl font-semibold">BTC / ETH 当前快照进度</h3>
        </div>
        <div className="grid gap-4 lg:grid-cols-2">
          {Object.entries(state.symbols).map(([symbol, overview]) => (
            <article
              key={symbol}
              className="rounded-[24px] border border-[var(--line)] bg-[var(--panel)] p-5"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs uppercase tracking-[0.24em] text-[var(--muted)]">{symbol}</p>
                  <h4 className="mt-2 text-xl font-semibold">{formatAnalysisViewState(overview.state)}</h4>
                </div>
                <span className="rounded-full border border-[var(--line)] px-3 py-1 text-xs uppercase tracking-[0.16em] text-[var(--muted)]">
                  {formatDashboardRuntimeStatus(overview.diagnostics?.status ?? 'delayed')}
                </span>
              </div>
              <p className="mt-4 text-sm leading-7 text-[var(--muted)]">
                {overview.state_reason ?? formatAnalysisViewStateAction(overview.state)}
              </p>
              <div className="mt-5 grid gap-3 md:grid-cols-2">
                <DiagMetric
                  label="环境快照"
                  value={overview.environment ? formatDateTimeLabel(overview.environment.snapshot_time) : '暂无'}
                />
                <DiagMetric
                  label="摘要状态"
                  value={overview.summary ? '已准备完成' : '未生成'}
                />
                <DiagMetric
                  label="最近 5m 收盘价"
                  value={
                    overview.latest_price_5m
                      ? `${overview.latest_price_5m.price}（${formatDateTimeLabel(
                          overview.latest_price_5m.candle_time,
                        )}）`
                      : '暂无'
                  }
                />
                <DiagMetric
                  label="活动信号数"
                  value={String(overview.signals.length)}
                />
              </div>
            </article>
          ))}
        </div>
      </section>
    </section>
  );
}

function DiagMetric({
  label,
  value,
  subtle = false,
}: {
  label: string;
  value: string;
  subtle?: boolean;
}): React.JSX.Element {
  return (
    <div className="rounded-[20px] border border-[var(--line)] bg-[var(--panel-strong)] px-4 py-4">
      <p className="text-xs uppercase tracking-[0.18em] text-[var(--muted)]">{label}</p>
      <p className={`mt-3 text-sm leading-6 ${subtle ? 'text-[var(--muted)]' : 'text-white'}`}>
        {value}
      </p>
    </div>
  );
}
