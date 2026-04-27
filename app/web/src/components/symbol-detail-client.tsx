'use client';

import Link from 'next/link';
import { useEffect, useEffectEvent, useMemo, useState } from 'react';

import { fetchSymbolOverview } from '@/lib/api';
import {
  formatAlignmentStatus,
  formatAnalysisViewState,
  formatAnalysisViewStateAction,
  formatAnalysisViewStateBadge,
  formatBusinessText,
  formatContextLabel,
  formatDashboardRuntimeStatus,
  formatDirection,
  formatEnvironmentLabel,
  formatLocalDateTimeLabel,
  formatNoTradeReason,
  formatPositionHint,
  formatRiskLevel,
  formatSetupType,
  formatSignalStatus,
  formatStructureHealth,
  formatStructureLabel,
  formatTradableSummary,
} from '@/lib/labels';
import {
  DataSourceDiagnostics,
  EnvironmentSnapshot,
  IndicatorSnapshot,
  MarketCandle,
  SignalCandidate,
  StructureSnapshot,
  SymbolOption,
  SymbolOverview,
} from '@/lib/types';

interface SymbolDetailClientProps {
  symbol: string;
}

interface SymbolDetailState {
  symbolOption: SymbolOption | null;
  summary: SymbolOverview['summary'];
  environment: EnvironmentSnapshot | null;
  diagnostics: DataSourceDiagnostics | null;
  candles: MarketCandle[];
  activeTimeframes: string[];
  indicators: Record<string, IndicatorSnapshot>;
  structures: Record<string, StructureSnapshot>;
  signals: SignalCandidate[];
  viewState: SymbolOverview['state'];
  stateReason: string | null;
  loading: boolean;
  error: string | null;
}

export function SymbolDetailClient({
  symbol,
}: SymbolDetailClientProps): React.JSX.Element {
  const normalizedSymbol = symbol.toUpperCase();
  const [state, setState] = useState<SymbolDetailState>({
    symbolOption: null,
    summary: null,
    environment: null,
    diagnostics: null,
    candles: [],
    activeTimeframes: [],
    indicators: {},
    structures: {},
    signals: [],
    viewState: 'snapshot_pending',
    stateReason: null,
    loading: true,
    error: null,
  });

  const loadOverview = useEffectEvent(async (fresh = false): Promise<void> => {
    const overview = await fetchSymbolOverview(normalizedSymbol, { fresh });

    setState({
      symbolOption: overview.symbol,
      summary: overview.summary,
      environment: overview.environment,
      diagnostics: overview.diagnostics,
      candles: overview.candles,
      activeTimeframes: overview.active_timeframes,
      indicators: overview.indicators,
      structures: overview.structures,
      signals: overview.signals,
      viewState: overview.state,
      stateReason: overview.state_reason,
      loading: false,
      error: null,
    });
  });

  useEffect(() => {
    let cancelled = false;

    async function load(): Promise<void> {
      try {
        await loadOverview();
      } catch (error) {
        if (!cancelled) {
          setState((current) => ({
            ...current,
            loading: false,
            error: error instanceof Error ? error.message : '加载标的详情失败。',
          }));
        }
      }
    }

    void load();

    return () => {
      cancelled = true;
    };
  }, [normalizedSymbol]);

  const latestPrice = state.candles[0]?.close ?? null;
  const priceChange = useMemo(() => {
    if (state.candles.length < 2) {
      return null;
    }

    const latest = Number(state.candles[0].close);
    const previous = Number(state.candles[1].close);

    if (!Number.isFinite(latest) || !Number.isFinite(previous) || previous === 0) {
      return null;
    }

    return ((latest - previous) / previous) * 100;
  }, [state.candles]);

  if (state.loading) {
    return (
      <section className="rounded-[28px] border border-[var(--line)] bg-[var(--panel)] px-6 py-14 text-center text-[var(--muted)]">
        正在加载标的详情...
      </section>
    );
  }

  if (state.error) {
    return (
      <section className="space-y-4">
        <Link
          href="/"
          className="inline-flex rounded-full border border-[var(--line)] px-4 py-2 text-sm text-[var(--muted)] transition hover:border-[var(--bull)] hover:text-white"
        >
          返回总览
        </Link>
        <article className="rounded-[28px] border border-rose-400/20 bg-rose-400/10 px-6 py-10 text-sm text-rose-100">
          <p>{state.error}</p>
        </article>
      </section>
    );
  }

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <Link
            href="/"
            className="inline-flex rounded-full border border-[var(--line)] px-4 py-2 text-sm text-[var(--muted)] transition hover:border-[var(--bull)] hover:text-white"
          >
            返回总览
          </Link>
          <p className="mt-4 text-xs uppercase tracking-[0.32em] text-[var(--muted)]">
            标的详情
          </p>
          <h2 className="mt-2 text-3xl font-semibold">{normalizedSymbol}</h2>
          <p className="mt-2 text-sm text-[var(--muted)]">
            {formatBusinessText(
              state.summary?.summary_short ??
                state.stateReason ??
                '当前正在等待该标的的分析快照。',
            )}
          </p>
        </div>
        <div className="rounded-[24px] border border-[var(--line)] bg-[var(--panel)] px-5 py-4">
          <p className="text-xs uppercase tracking-[0.28em] text-[var(--muted)]">当前价格</p>
          <p className="mt-3 text-3xl font-semibold text-white">{latestPrice ?? '暂无'}</p>
          <p
            className={`mt-2 text-sm ${
              priceChange === null
                ? 'text-[var(--muted)]'
                : priceChange >= 0
                  ? 'text-emerald-300'
                  : 'text-rose-300'
            }`}
          >
            {priceChange === null ? '暂无 15m 涨跌幅' : `15m 涨跌 ${priceChange.toFixed(2)}%`}
          </p>
        </div>
      </div>

      {state.diagnostics ? (
        <article className="rounded-[28px] border border-[var(--line)] bg-[var(--panel)] p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs uppercase tracking-[0.3em] text-[var(--muted)]">数据链路</p>
              <h3 className="mt-2 text-2xl font-semibold">当前标的所处运行态</h3>
            </div>
            <span className="rounded-full border border-[var(--line)] px-3 py-1 text-xs uppercase tracking-[0.16em] text-[var(--muted)]">
              {formatDashboardRuntimeStatus(state.diagnostics.status)}
            </span>
          </div>
          <div className="mt-5 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            <MetricCard
              label="连接模式"
              value={state.diagnostics.mode === 'ws' ? 'WebSocket' : 'REST 轮询'}
            />
            <MetricCard
              label="WS 状态"
              value={state.diagnostics.ws_connected ? '已连接' : '未连接'}
            />
            <MetricCard
              label="最新行情"
              value={formatDateTime(state.diagnostics.last_market_data_time)}
            />
            <MetricCard
              label="建议动作"
              value={formatBusinessText(state.diagnostics.current_action)}
            />
          </div>
        </article>
      ) : null}

      {state.summary && state.environment ? (
        <div className="grid gap-4 lg:grid-cols-[1.2fr_0.8fr]">
          <article className="rounded-[28px] border border-[var(--line)] bg-[var(--panel)] p-5">
            <p className="text-xs uppercase tracking-[0.3em] text-[var(--muted)]">头部状态</p>
            <h3 className="mt-2 text-2xl font-semibold">环境与交易许可</h3>
            <div className="mt-5 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
              <MetricCard
                label="环境标签"
                value={formatEnvironmentLabel(state.environment.environment_label)}
              />
              <MetricCard label="风险等级" value={formatRiskLevel(state.environment.risk_level)} />
              <MetricCard
                label="交易许可"
                value={state.environment.trade_permission ? '允许交易' : '暂不交易'}
              />
              <MetricCard
                label="周期一致性"
                value={formatAlignmentStatus(state.environment.alignment_status)}
              />
            </div>
            {state.environment.no_trade_reason ? (
              <p className="mt-4 rounded-[20px] border border-rose-400/20 bg-rose-400/10 px-4 py-3 text-sm text-rose-100">
                {formatNoTradeReason(state.environment.no_trade_reason)}
              </p>
            ) : null}
          </article>

          <article className="rounded-[28px] border border-[var(--line)] bg-[var(--panel)] p-5">
            <p className="text-xs uppercase tracking-[0.3em] text-[var(--muted)]">市场摘要</p>
            <h3 className="mt-2 text-2xl font-semibold">当前环境解读</h3>
            <p className="mt-4 text-sm leading-7 text-[var(--muted)]">
              {formatBusinessText(state.summary.summary_long)}
            </p>
            <div className="mt-5 space-y-3">
              <SummaryLine
                label="策略提示"
                value={formatBusinessText(state.summary.strategy_hint)}
              />
              <SummaryLine label="风险提示" value={formatBusinessText(state.summary.risk_note)} />
              <SummaryLine
                label="交易结论"
                value={formatTradableSummary(state.summary.tradable_summary)}
              />
            </div>
          </article>
        </div>
      ) : (
        <article className="rounded-[28px] border border-dashed border-[var(--line)] bg-[var(--panel)] p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs uppercase tracking-[0.3em] text-[var(--muted)]">当前状态</p>
              <h3 className="mt-2 text-2xl font-semibold">{formatAnalysisViewState(state.viewState)}</h3>
            </div>
            <span className="rounded-full border border-[var(--line)] px-3 py-1 text-xs uppercase tracking-[0.16em] text-[var(--muted)]">
              {formatAnalysisViewStateBadge(state.viewState)}
            </span>
          </div>
          <p className="mt-4 text-sm leading-7 text-[var(--muted)]">
            {state.stateReason ?? '当前标的详情仍在初始化。'}
          </p>
          <div className="mt-5 grid gap-3 md:grid-cols-2">
            <SummaryLine label="建议操作" value={formatAnalysisViewStateAction(state.viewState)} />
            <SummaryLine
              label="当前进展"
              value="只要环境快照和市场摘要写入完成，页面会自动恢复为完整分析视图。"
            />
          </div>
        </article>
      )}

      {state.environment ? (
        <section className="space-y-3">
          <div>
            <p className="text-xs uppercase tracking-[0.32em] text-[var(--muted)]">多周期分析</p>
            <h3 className="mt-2 text-2xl font-semibold">按系统启用周期同步查看</h3>
          </div>
          <div className="grid gap-4 xl:grid-cols-4">
            {state.activeTimeframes.map((timeframe) => (
              <TimeframePanel
                key={timeframe}
                timeframe={timeframe}
                context={readContextForTimeframe(state.environment!, timeframe)}
                indicator={state.indicators[timeframe]}
                structure={state.structures[timeframe]}
              />
            ))}
          </div>
        </section>
      ) : null}

      <section className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-xs uppercase tracking-[0.32em] text-[var(--muted)]">当前有效信号</p>
            <h3 className="mt-2 text-2xl font-semibold">该标的正在跟踪的机会</h3>
          </div>
          <span className="rounded-full border border-[var(--line)] px-3 py-1 text-xs uppercase tracking-[0.18em] text-[var(--muted)]">
            {state.signals.length} 条信号
          </span>
        </div>
        {state.signals.length === 0 ? (
          <div className="rounded-[24px] border border-dashed border-[var(--line)] bg-[var(--panel)] px-5 py-6 text-sm text-[var(--muted)]">
            {state.summary && state.environment
              ? '分析快照已就绪，但当前真实行情下还没有满足条件的活动信号。'
              : '快照还未准备完成，当前暂时没有可展示的活动信号。'}
          </div>
        ) : (
          <div className="grid gap-4 lg:grid-cols-2">
            {state.signals.map((signal) => (
              <article
                key={signal.signal_uuid}
                className="rounded-[24px] border border-[var(--line)] bg-[var(--panel)] p-5"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs uppercase tracking-[0.24em] text-[var(--muted)]">
                      {formatSetupType(signal.setup_type)}
                    </p>
                    <h4 className="mt-2 text-xl font-semibold">
                      {formatDirection(signal.direction)} · {signal.final_score ?? '暂无'}
                    </h4>
                  </div>
                  <span className="rounded-full border border-[var(--line)] px-3 py-1 text-xs uppercase tracking-[0.18em] text-[var(--muted)]">
                    {formatSignalStatus(signal.signal_status)}
                  </span>
                </div>
                <div className="mt-4 flex flex-wrap gap-3 text-sm text-[var(--muted)]">
                  <span>仓位：{formatPositionHint(signal.position_hint)}</span>
                  <span>环境：{formatEnvironmentLabel(signal.environment_label)}</span>
                  <span>生成：{formatLocalDateTimeLabel(signal.created_at)}</span>
                </div>
                <Link
                  href={`/signals/${signal.signal_uuid}`}
                  className="mt-4 inline-flex rounded-full border border-[var(--line)] px-4 py-2 text-sm text-[var(--muted)] transition hover:border-[var(--bull)] hover:text-white"
                >
                  查看信号详情
                </Link>
              </article>
            ))}
          </div>
        )}
      </section>

      {state.environment ? (
        <section className="rounded-[28px] border border-[var(--line)] bg-[var(--panel)] p-5">
          <p className="text-xs uppercase tracking-[0.3em] text-[var(--muted)]">状态变化时间线</p>
          <h3 className="mt-2 text-2xl font-semibold">环境切换历史</h3>
          <p className="mt-4 max-w-3xl text-sm leading-7 text-[var(--muted)]">
            当前版本还没有接入环境历史快照 API，因此这里先保留为说明区域。后续会在专门的历史接口完成后，展示该标的的环境切换时间线。
          </p>
          <div className="mt-4 rounded-[20px] border border-[var(--line)] bg-[var(--panel-strong)] px-4 py-4 text-sm text-[var(--muted)]">
            最新环境时间：{formatDateTime(state.environment.snapshot_time)}
          </div>
        </section>
      ) : null}
    </section>
  );
}

function TimeframePanel({
  timeframe,
  context,
  indicator,
  structure,
}: {
  timeframe: string;
  context: string | null;
  indicator?: IndicatorSnapshot;
  structure?: StructureSnapshot;
}): React.JSX.Element {
  return (
    <article className="rounded-[24px] border border-[var(--line)] bg-[var(--panel)] p-5">
      <p className="text-xs uppercase tracking-[0.28em] text-[var(--muted)]">{timeframe}</p>
      <h4 className="mt-2 text-xl font-semibold">{formatContextLabel(context)}</h4>
      <div className="mt-4 space-y-3 text-sm text-[var(--muted)]">
        <PanelLine label="EMA 排列" value={describeEmaStack(indicator)} />
        <PanelLine label="ATR" value={indicator?.atr ?? '暂无'} />
        <PanelLine label="波动率" value={indicator?.volatility_score ?? '暂无'} />
        <PanelLine label="趋势斜率" value={indicator?.trend_slope_score ?? '暂无'} />
        <PanelLine label="结构摘要" value={formatStructureLabel(structure?.structure_label)} />
        <PanelLine label="结构健康度" value={formatStructureHealth(structure?.structure_health)} />
        <PanelLine
          label="支撑区"
          value={formatRange(structure?.support_zone_low, structure?.support_zone_high)}
        />
        <PanelLine
          label="阻力区"
          value={formatRange(
            structure?.resistance_zone_low,
            structure?.resistance_zone_high,
          )}
        />
      </div>
    </article>
  );
}

function MetricCard({ label, value }: { label: string; value: string }): React.JSX.Element {
  return (
    <div className="rounded-[20px] border border-[var(--line)] bg-[var(--panel-strong)] px-4 py-4">
      <p className="text-xs uppercase tracking-[0.22em] text-[var(--muted)]">{label}</p>
      <p className="mt-3 text-base text-white">{value}</p>
    </div>
  );
}

function SummaryLine({ label, value }: { label: string; value: string }): React.JSX.Element {
  return (
    <div className="rounded-[20px] border border-[var(--line)] bg-[var(--panel-strong)] px-4 py-4">
      <p className="text-xs uppercase tracking-[0.22em] text-[var(--muted)]">{label}</p>
      <p className="mt-3 text-sm leading-6 text-white">{value}</p>
    </div>
  );
}

function PanelLine({ label, value }: { label: string; value: string }): React.JSX.Element {
  return (
    <div className="rounded-[16px] bg-[var(--panel-strong)] px-3 py-3">
      <p className="text-[11px] uppercase tracking-[0.2em] text-[var(--muted)]">{label}</p>
      <p className="mt-2 text-white">{value}</p>
    </div>
  );
}

function readContextForTimeframe(
  environment: EnvironmentSnapshot,
  timeframe: string,
): string | null {
  if (timeframe === '4h') {
    return environment.context_4h;
  }

  if (timeframe === '1h') {
    return environment.context_1h;
  }

  if (timeframe === '15m') {
    return environment.context_15m;
  }

  return environment.context_5m;
}

function describeEmaStack(indicator?: IndicatorSnapshot): string {
  if (!indicator) {
    return '暂无';
  }

  const ema7 = Number(indicator.ema7 ?? 0);
  const ema21 = Number(indicator.ema21 ?? 0);
  const ema55 = Number(indicator.ema55 ?? 0);
  const ema100 = Number(indicator.ema100 ?? 0);
  const ema200 = Number(indicator.ema200 ?? 0);

  if ([ema7, ema21, ema55, ema100, ema200].some((value) => !Number.isFinite(value) || value === 0)) {
    return '暂无';
  }

  if (ema7 > ema21 && ema21 > ema55 && ema55 > ema100 && ema100 > ema200) {
    return '多头顺排';
  }

  if (ema7 < ema21 && ema21 < ema55 && ema55 < ema100 && ema100 < ema200) {
    return '空头顺排';
  }

  return '均线交错';
}

function formatRange(low?: string | null, high?: string | null): string {
  if (!low && !high) {
    return '暂无';
  }

  if (low && high) {
    return `${low} - ${high}`;
  }

  return low ?? high ?? '暂无';
}

function formatDateTime(value: string | null): string {
  if (!value) {
    return '暂无';
  }

  return new Date(value).toLocaleString('zh-CN', {
    hour12: false,
    timeZone: 'Asia/Shanghai',
  });
}
