'use client';

import {
  startTransition,
  useDeferredValue,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
} from 'react';

import { fetchTerminalSnapshot } from '@/lib/api';
import {
  formatAlignmentStatus,
  formatContextLabel,
  formatDirection,
  formatEnvironmentLabel,
  formatOverlayLevelKind,
  formatPositionHint,
  formatRiskLevel,
  formatSetupType,
  formatSignalStatus,
  formatStructureHealth,
  formatStructureLabel,
} from '@/lib/labels';
import type {
  IndicatorSnapshot,
  StructureSnapshot,
  TerminalOverlayVisibility,
  TerminalSnapshot,
} from '@/lib/types';
import {
  buildTradingViewWidgetOptions,
  buildTerminalOverlaySummary,
  pickPrimaryTerminalSignal,
  resolveTradingViewInterval,
  resolveTradingViewSymbol,
} from '@/lib/terminal-view';
import { SelectField } from '@/components/ui/select-field';

const DEFAULT_SYMBOL = 'BTCUSDT';
const DEFAULT_TIMEFRAME = '15m';
const DEFAULT_STRATEGY = 'all';
const TRADINGVIEW_SCRIPT_URL = 'https://s3.tradingview.com/tv.js';
const TRADINGVIEW_CONTAINER_ID = 'tradingview-terminal-chart';

type TradingViewWidgetInstance = {
  remove?: () => void;
};

declare global {
  interface Window {
    TradingView?: {
      widget: new (options: Record<string, unknown>) => TradingViewWidgetInstance;
    };
    __tradingViewScriptPromise?: Promise<void>;
  }
}

export function TradingTerminalClient(): React.JSX.Element {
  const [snapshot, setSnapshot] = useState<TerminalSnapshot | null>(null);
  const [selectedSymbol, setSelectedSymbol] = useState(DEFAULT_SYMBOL);
  const [selectedTimeframe, setSelectedTimeframe] = useState(DEFAULT_TIMEFRAME);
  const [selectedStrategy, setSelectedStrategy] = useState(DEFAULT_STRATEGY);
  const [overlayVisibility, setOverlayVisibility] = useState<TerminalOverlayVisibility>({
    signals: true,
    structure: true,
    context: true,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [widgetError, setWidgetError] = useState<string | null>(null);
  const chartHostRef = useRef<HTMLDivElement | null>(null);
  const widgetRef = useRef<TradingViewWidgetInstance | null>(null);
  const deferredSnapshot = useDeferredValue(snapshot);

  const loadSnapshot = useEffectEvent(async (): Promise<void> => {
    setLoading(true);
    setError(null);

    try {
      const next = await fetchTerminalSnapshot({
        symbol: selectedSymbol,
        timeframe: selectedTimeframe,
        strategy: selectedStrategy,
      });

      setSnapshot(next);
      setOverlayVisibility(next.overlay.visibility_defaults);
    } catch (nextError) {
      setError(nextError instanceof Error ? nextError.message : '图表终端加载失败。');
    } finally {
      setLoading(false);
    }
  });

  useEffect(() => {
    void loadSnapshot();
  }, [selectedSymbol, selectedTimeframe, selectedStrategy]);

  useEffect(() => {
    if (!deferredSnapshot || !chartHostRef.current) {
      return;
    }

    const currentSnapshot = deferredSnapshot;
    let cancelled = false;

    async function mountWidget(): Promise<void> {
      try {
        setWidgetError(null);
        await loadTradingViewLibrary();

        if (cancelled || !chartHostRef.current || !window.TradingView?.widget) {
          return;
        }

        widgetRef.current?.remove?.();
        chartHostRef.current.innerHTML = '';

        widgetRef.current = new window.TradingView.widget(
          buildTradingViewWidgetOptions({
            symbol: resolveTradingViewSymbol(currentSnapshot.symbol),
            interval: resolveTradingViewInterval(currentSnapshot.selected_timeframe),
            containerId: TRADINGVIEW_CONTAINER_ID,
          }),
        );
      } catch (nextError) {
        if (!cancelled) {
          setWidgetError(
            nextError instanceof Error
              ? nextError.message
              : 'TradingView 图表脚本加载失败。',
          );
        }
      }
    }

    void mountWidget();

    return () => {
      cancelled = true;
      widgetRef.current?.remove?.();
      widgetRef.current = null;
      if (chartHostRef.current) {
        chartHostRef.current.innerHTML = '';
      }
    };
  }, [deferredSnapshot]);

  const primarySignal = deferredSnapshot
    ? pickPrimaryTerminalSignal(deferredSnapshot.active_signals, selectedStrategy)
    : null;
  const overlaySummary = deferredSnapshot
    ? buildTerminalOverlaySummary(deferredSnapshot.overlay.levels, overlayVisibility)
    : null;

  return (
    <section className="flex min-h-0 flex-1 flex-col gap-4 pb-2">
      <div className="rounded-[28px] border border-[var(--line)] bg-[var(--panel)] p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs uppercase tracking-[0.3em] text-[var(--muted)]">TradingView Terminal</p>
            <h2 className="mt-2 text-3xl font-semibold text-white">独立图表终端</h2>
            <p className="mt-3 max-w-3xl text-sm leading-7 text-[var(--muted)]">
              行情图表由 TradingView 提供，策略叠加与风险上下文由当前系统输出。当前版本保持只读和轻交互，后续可平滑升级为正式 Charting Library 适配器。
            </p>
          </div>
          <div className="rounded-[20px] border border-[var(--line)] bg-[var(--panel-strong)] px-4 py-3 text-sm text-[var(--muted)]">
            <p>模式：混合供数</p>
            <p className="mt-2">终端职责：只读 / 轻交互 / 低侵入</p>
          </div>
        </div>

        <div className="mt-5 grid gap-3 xl:grid-cols-[1.1fr_0.7fr_0.7fr_auto]">
          <SelectField
            value={selectedSymbol}
            onChange={(event) => {
              const next = event.target.value;
              startTransition(() => setSelectedSymbol(next));
            }}
          >
            {(snapshot?.available_symbols ?? []).length > 0
              ? (snapshot?.available_symbols ?? []).map((item) => (
                  <option key={item.symbol} value={item.symbol}>
                    {item.symbol}
                  </option>
                ))
              : [<option key={DEFAULT_SYMBOL} value={DEFAULT_SYMBOL}>{DEFAULT_SYMBOL}</option>]}
          </SelectField>
          <SelectField
            value={selectedTimeframe}
            onChange={(event) => {
              const next = event.target.value;
              startTransition(() => setSelectedTimeframe(next));
            }}
          >
            {(snapshot?.available_timeframes ?? [DEFAULT_TIMEFRAME]).map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </SelectField>
          <SelectField
            value={selectedStrategy}
            onChange={(event) => {
              const next = event.target.value;
              startTransition(() => setSelectedStrategy(next));
            }}
          >
            {(snapshot?.strategies ?? []).length > 0
              ? (snapshot?.strategies ?? []).map((item) => (
                  <option key={item.key} value={item.key}>
                    {item.label}
                  </option>
                ))
              : [<option key={DEFAULT_STRATEGY} value={DEFAULT_STRATEGY}>全部策略</option>]}
          </SelectField>
          <div className="flex flex-wrap gap-2">
            <TogglePill
              active={overlayVisibility.signals}
              onClick={() => setOverlayVisibility((current) => ({
                ...current,
                signals: !current.signals,
              }))}
            >
              信号层
            </TogglePill>
            <TogglePill
              active={overlayVisibility.structure}
              onClick={() => setOverlayVisibility((current) => ({
                ...current,
                structure: !current.structure,
              }))}
            >
              结构层
            </TogglePill>
            <TogglePill
              active={overlayVisibility.context}
              onClick={() => setOverlayVisibility((current) => ({
                ...current,
                context: !current.context,
              }))}
            >
              上下文
            </TogglePill>
          </div>
        </div>
      </div>

      {error ? (
        <article className="rounded-[28px] border border-rose-400/30 bg-rose-400/10 px-5 py-6 text-sm text-rose-100">
          {error}
        </article>
      ) : null}

      <div className="grid min-h-0 flex-1 items-start gap-4 xl:grid-cols-[minmax(0,1.5fr)_420px]">
        <article className="terminal-chart-shell rounded-[28px] border border-[var(--line)] bg-[var(--panel)] p-4">
          <div className="flex items-center justify-between gap-3 px-2 pb-3">
            <div>
              <p className="text-xs uppercase tracking-[0.22em] text-[var(--muted)]">Chart Stage</p>
              <h3 className="mt-2 text-xl font-semibold text-white">
                {deferredSnapshot?.symbol.symbol ?? selectedSymbol} · {selectedTimeframe}
              </h3>
            </div>
            <div className="text-right text-xs text-[var(--muted)]">
              <p>数据源：TradingView + 内部叠加</p>
              <p className="mt-2">{loading ? '正在刷新快照…' : '终端快照已同步'}</p>
            </div>
          </div>
          <div
            ref={chartHostRef}
            id={TRADINGVIEW_CONTAINER_ID}
            className="terminal-chart-host overflow-hidden rounded-[24px] border border-[var(--line)] bg-[rgba(5,10,19,0.86)]"
          />
          {widgetError ? (
            <div className="mt-3 rounded-[18px] border border-amber-300/20 bg-amber-300/10 px-4 py-3 text-sm text-amber-100">
              {widgetError}
            </div>
          ) : null}
        </article>

        <aside className="space-y-4">
          <TerminalInfoCard
            eyebrow="环境"
            title={deferredSnapshot?.environment
              ? formatEnvironmentLabel(deferredSnapshot.environment.environment_label)
              : '等待环境快照'}
            body={
              deferredSnapshot?.environment
                ? `风险 ${formatRiskLevel(deferredSnapshot.environment.risk_level)}，对齐 ${formatAlignmentStatus(deferredSnapshot.environment.alignment_status)}。`
                : '当前终端正在等待分析服务返回环境摘要。'
            }
            lines={
              deferredSnapshot?.environment
                ? [
                    `偏向：${deferredSnapshot.environment.strategy_bias ?? '暂无'}`,
                    `交易许可：${deferredSnapshot.environment.trade_permission ? '允许' : '限制'}`,
                    deferredSnapshot.environment.no_trade_reason
                      ? `原因：${deferredSnapshot.environment.no_trade_reason}`
                      : '暂无额外禁用原因',
                  ]
                : ['暂无环境快照']
            }
          />

          <TerminalInfoCard
            eyebrow="策略"
            title={primarySignal ? formatSetupType(primarySignal.setup_type) : '当前无活动信号'}
            body={
              primarySignal
                ? `${formatDirection(primarySignal.direction)} · ${primarySignal.final_score ?? '暂无分数'} · ${formatSignalStatus(primarySignal.signal_status)}`
                : '当前筛选条件下没有可聚焦的活动信号。'
            }
            lines={
              primarySignal
                ? [
                    `仓位：${formatPositionHint(primarySignal.position_hint)}`,
                    `环境：${formatEnvironmentLabel(primarySignal.environment_label)}`,
                    `生成时间：${formatLocalDateTime(primarySignal.created_at)}`,
                  ]
                : ['可以切换策略或标的查看其他终端快照']
            }
          />

          <TerminalInfoCard
            eyebrow="叠加"
            title={`${overlaySummary?.visibleLevels.length ?? 0} 个当前可见价位`}
            body="终端价位层目前通过外围叠加面板展示，后续切换到正式 Charting Library 后可直接映射为图上绘制对象。"
            lines={[
              `信号价位：${overlaySummary?.signalCount ?? 0}`,
              `结构价位：${overlaySummary?.structureCount ?? 0}`,
              `可见层：${readVisibleLayers(overlayVisibility)}`,
            ]}
          />
        </aside>
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]">
        <article className="rounded-[28px] border border-[var(--line)] bg-[var(--panel)] p-5">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-xs uppercase tracking-[0.24em] text-[var(--muted)]">Overlay Levels</p>
              <h3 className="mt-2 text-xl font-semibold text-white">终端价位层</h3>
            </div>
            <span className="rounded-full border border-[var(--line)] px-3 py-1 text-xs text-[var(--muted)]">
              {overlaySummary?.visibleLevels.length ?? 0} 项
            </span>
          </div>
          <div className="mt-4 grid gap-3 md:grid-cols-2">
            {(overlaySummary?.visibleLevels ?? []).map((level) => (
              <div
                key={level.id}
                className="rounded-[20px] border border-[var(--line)] bg-[var(--panel-strong)] px-4 py-4"
              >
                <div className="flex items-center justify-between gap-3">
                  <p className="text-sm font-medium text-white">{level.label}</p>
                  <span className="text-[11px] uppercase tracking-[0.18em] text-[var(--muted)]">
                    {formatOverlayLevelKind(level.kind)}
                  </span>
                </div>
                <p className="mt-3 text-sm text-[var(--muted)]">
                  {level.high ? `${level.low} - ${level.high}` : level.low ?? '暂无'}
                </p>
              </div>
            ))}
            {(overlaySummary?.visibleLevels.length ?? 0) === 0 ? (
              <div className="rounded-[20px] border border-dashed border-[var(--line)] px-4 py-5 text-sm text-[var(--muted)]">
                当前没有可显示的价位层，或相关图层已被你隐藏。
              </div>
            ) : null}
          </div>
        </article>

        <article className="rounded-[28px] border border-[var(--line)] bg-[var(--panel)] p-5">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-xs uppercase tracking-[0.24em] text-[var(--muted)]">Context Rail</p>
              <h3 className="mt-2 text-xl font-semibold text-white">多周期上下文</h3>
            </div>
            <span className="rounded-full border border-[var(--line)] px-3 py-1 text-xs text-[var(--muted)]">
              {deferredSnapshot?.available_timeframes.length ?? 0} 周期
            </span>
          </div>
          <div className="mt-4 grid gap-3">
            {(overlayVisibility.context ? deferredSnapshot?.available_timeframes : [])?.map((timeframe) => (
              <TimeframeSummaryCard
                key={timeframe}
                timeframe={timeframe}
                indicator={deferredSnapshot?.indicators[timeframe]}
                structure={deferredSnapshot?.structures[timeframe]}
                context={
                  timeframe === '4h'
                    ? deferredSnapshot?.environment?.context_4h ?? null
                    : timeframe === '1h'
                      ? deferredSnapshot?.environment?.context_1h ?? null
                      : timeframe === '15m'
                        ? deferredSnapshot?.environment?.context_15m ?? null
                        : deferredSnapshot?.environment?.context_5m ?? null
                }
              />
            ))}
            {!overlayVisibility.context ? (
              <div className="rounded-[20px] border border-dashed border-[var(--line)] px-4 py-5 text-sm text-[var(--muted)]">
                你已隐藏上下文层，可以随时在顶部工具条重新打开。
              </div>
            ) : null}
          </div>
        </article>
      </div>
    </section>
  );
}

function TogglePill({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}): React.JSX.Element {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-full border px-3 py-2 text-sm transition ${
        active
          ? 'border-[var(--bull)] bg-[var(--bull)]/12 text-white'
          : 'border-[var(--line)] text-[var(--muted)] hover:border-[var(--bull)] hover:text-white'
      }`}
    >
      {children}
    </button>
  );
}

function TerminalInfoCard({
  eyebrow,
  title,
  body,
  lines,
}: {
  eyebrow: string;
  title: string;
  body: string;
  lines: string[];
}): React.JSX.Element {
  return (
    <article className="rounded-[28px] border border-[var(--line)] bg-[var(--panel)] p-5">
      <p className="text-xs uppercase tracking-[0.24em] text-[var(--muted)]">{eyebrow}</p>
      <h3 className="mt-2 text-xl font-semibold text-white">{title}</h3>
      <p className="mt-3 text-sm leading-7 text-[var(--muted)]">{body}</p>
      <div className="mt-4 space-y-2">
        {lines.map((line) => (
          <div
            key={line}
            className="rounded-[18px] border border-[var(--line)] bg-[var(--panel-strong)] px-4 py-3 text-sm text-[var(--muted)]"
          >
            {line}
          </div>
        ))}
      </div>
    </article>
  );
}

function TimeframeSummaryCard({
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
    <div className="rounded-[20px] border border-[var(--line)] bg-[var(--panel-strong)] p-4">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm font-medium text-white">{timeframe}</p>
        <span className="text-[11px] uppercase tracking-[0.18em] text-[var(--muted)]">
          {formatStructureHealth(structure?.structure_health)}
        </span>
      </div>
      <p className="mt-3 text-sm text-[var(--muted)]">{formatContextLabel(context)}</p>
      <div className="mt-3 grid gap-2 text-sm text-[var(--muted)] md:grid-cols-2">
        <span>EMA：{readEmaStack(indicator)}</span>
        <span>ATR：{indicator?.atr ?? '暂无'}</span>
        <span>结构：{formatStructureLabel(structure?.structure_label)}</span>
        <span>阻力：{formatRange(structure?.resistance_zone_low, structure?.resistance_zone_high)}</span>
      </div>
    </div>
  );
}

function readEmaStack(indicator?: IndicatorSnapshot): string {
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

function readVisibleLayers(visibility: TerminalOverlayVisibility): string {
  return [
    visibility.signals ? '信号' : null,
    visibility.structure ? '结构' : null,
    visibility.context ? '上下文' : null,
  ]
    .filter((item): item is string => Boolean(item))
    .join(' / ') || '无';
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

function formatLocalDateTime(value?: string): string {
  if (!value) {
    return '暂无';
  }

  return new Date(value).toLocaleString('zh-CN', {
    hour12: false,
  });
}

async function loadTradingViewLibrary(): Promise<void> {
  if (typeof window === 'undefined') {
    return;
  }

  if (window.TradingView?.widget) {
    return;
  }

  if (window.__tradingViewScriptPromise) {
    return window.__tradingViewScriptPromise;
  }

  window.__tradingViewScriptPromise = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(
      'script[data-tradingview-widget="true"]',
    );

    if (existing) {
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener('error', () => reject(new Error('TradingView 脚本加载失败。')), {
        once: true,
      });
      return;
    }

    const script = document.createElement('script');
    script.src = TRADINGVIEW_SCRIPT_URL;
    script.async = true;
    script.dataset.tradingviewWidget = 'true';
    script.onload = () => resolve();
    script.onerror = () => reject(new Error('TradingView 脚本加载失败。'));
    document.head.appendChild(script);
  });

  return window.__tradingViewScriptPromise;
}
