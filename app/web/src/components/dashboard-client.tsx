'use client';

import { useEffect, useEffectEvent, useRef, useState } from 'react';

import {
  fetchDashboardOverview,
  invalidateReadCache,
} from '@/lib/api';
import {
  formatAnalysisViewStateAction,
  formatBusinessText,
  formatDashboardRuntimeStatus,
  formatTradableSummary,
} from '@/lib/labels';
import {
  AnalysisSummary,
  DataSourceDiagnostics,
  DashboardStatus,
  EnvironmentSnapshot,
  HighPrioritySignal,
  SignalCandidate,
  SymbolOption,
} from '@/lib/types';
import { subscribeRealtimeEvent } from '@/lib/realtime';

import { EnvironmentCard } from './environment-card';
import { SignalTable } from './signal-table';
import { HighPrioritySignalList } from './high-priority-signal-list';

interface DashboardState {
  activeSymbols: SymbolOption[];
  environments: EnvironmentSnapshot[];
  summaries: Array<{ symbol: string; summary: AnalysisSummary }>;
  pendingSymbols: Array<{ symbol: string; reason: string }>;
  status: DashboardStatus | null;
  diagnostics: {
    data_source: DataSourceDiagnostics | null;
  } | null;
  highPrioritySignals: HighPrioritySignal[];
  signals: SignalCandidate[];
  activeSignalCount: number;
  pushedSignalCount: number;
  loading: boolean;
  error: string | null;
}

export function DashboardClient(): React.JSX.Element {
  const reloadInFlightRef = useRef(false);
  const queuedReloadRef = useRef(false);
  const [state, setState] = useState<DashboardState>({
    activeSymbols: [],
    environments: [],
    summaries: [],
    pendingSymbols: [],
    status: null,
    diagnostics: null,
    highPrioritySignals: [],
    signals: [],
    activeSignalCount: 0,
    pushedSignalCount: 0,
    loading: true,
    error: null,
  });

  const performLoadDashboard = useEffectEvent(async (fresh = false): Promise<void> => {
    try {
      const overview = await fetchDashboardOverview({ fresh });

      setState({
        activeSymbols: overview.active_symbols,
        status: overview.status,
        diagnostics: overview.diagnostics,
        environments: overview.environments,
        summaries: overview.summaries,
        pendingSymbols: overview.pending_symbols,
        signals: overview.signals,
        highPrioritySignals: overview.high_priority_signals,
        activeSignalCount: overview.active_signal_count,
        pushedSignalCount: overview.pushed_signal_count,
        loading: false,
        error: null,
      });
    } catch (error) {
      setState((current) => ({
        ...current,
        loading: false,
        error: error instanceof Error ? error.message : '加载首页数据失败。',
        }));
    }
  });

  const loadDashboard = useEffectEvent(async (fresh = false): Promise<void> => {
    if (reloadInFlightRef.current) {
      queuedReloadRef.current = true;
      return;
    }

    reloadInFlightRef.current = true;

    try {
      await performLoadDashboard(fresh);
    } finally {
      reloadInFlightRef.current = false;

      // 实时事件可能在一次刷新期间连续到达，这里把它们合并成“最多补跑一次”。
      if (queuedReloadRef.current) {
        queuedReloadRef.current = false;
        void loadDashboard(true);
      }
    }
  });

  useEffect(() => {
    void loadDashboard();
  }, []);

  useEffect(() => {
    // 实时层只负责提示“数据可能已更新”，页面仍回到既有 API 拉取路径，避免本地状态漂移。
    const unsubscribeSignal = subscribeRealtimeEvent('signal.status_changed', () => {
      invalidateReadCache('dashboard-overview');
      void loadDashboard(true);
    });
    const unsubscribeTrade = subscribeRealtimeEvent('trade.updated', () => {
      invalidateReadCache('dashboard-overview');
      void loadDashboard(true);
    });
    const unsubscribeEnvironment = subscribeRealtimeEvent('analysis.environment_changed', (payload) => {
      invalidateReadCache('dashboard-overview');
      invalidateReadCache(`symbol-overview:${payload.symbol}`);
      void loadDashboard(true);
    });

    return () => {
      unsubscribeSignal();
      unsubscribeTrade();
      unsubscribeEnvironment();
    };
  }, []);

  const highPriorityCount = state.highPrioritySignals.length;

  return (
    <section className="space-y-6">
      {state.status ? <SystemStatusBar status={state.status} /> : null}
      {state.diagnostics?.data_source ? (
        <DataSourceDiagnosticsPanel diagnostics={state.diagnostics.data_source} />
      ) : null}

      <div className="grid gap-4 md:grid-cols-3">
        <StatCard label="高优先级" value={String(highPriorityCount)} accent="text-[var(--bull)]" />
        <StatCard label="活跃信号" value={String(state.activeSignalCount)} accent="text-white" />
        <StatCard
          label="已推送信号"
          value={String(state.pushedSignalCount)}
          accent="text-[var(--accent)]"
        />
      </div>

      {state.error ? (
        <div className="rounded-[24px] border border-rose-400/20 bg-rose-400/10 px-5 py-4 text-sm text-rose-100">
          {state.error}
        </div>
      ) : null}

      <div className="grid gap-5 lg:grid-cols-2">
        {state.environments.map((item) => (
          <EnvironmentCard key={item.symbol} item={item} />
        ))}
        {state.pendingSymbols.map((item) => (
          <PendingSymbolCard key={item.symbol} symbol={item.symbol} reason={item.reason} />
        ))}
      </div>

      <section className="space-y-3">
        <div>
          <p className="text-xs uppercase tracking-[0.32em] text-[var(--muted)]">市场摘要</p>
          <h2 className="mt-2 text-2xl font-semibold">当前市场状态解读</h2>
        </div>
        <div className="grid gap-4 lg:grid-cols-2">
          {state.summaries.map((item) => (
            <article
              key={item.symbol}
              className="rounded-[24px] border border-[var(--line)] bg-[var(--panel)] p-5"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs uppercase tracking-[0.3em] text-[var(--muted)]">
                    {item.symbol}
                  </p>
                  <h3 className="mt-2 text-xl font-semibold">
                    {formatBusinessText(item.summary.summary_short)}
                  </h3>
                </div>
                <span className="rounded-full border border-[var(--line)] px-3 py-1 text-xs uppercase tracking-[0.18em] text-[var(--muted)]">
                  {formatTradableSummary(item.summary.tradable_summary)}
                </span>
              </div>
              <p className="mt-4 text-sm leading-7 text-[var(--muted)]">
                {formatBusinessText(item.summary.summary_long)}
              </p>
              <div className="mt-5 grid gap-3 md:grid-cols-2">
                <SummaryNote title="策略提示" body={formatBusinessText(item.summary.strategy_hint)} />
                <SummaryNote title="风险提示" body={formatBusinessText(item.summary.risk_note)} />
              </div>
            </article>
          ))}
          {state.pendingSymbols.map((item) => (
            <article
              key={`summary-${item.symbol}`}
              className="rounded-[24px] border border-dashed border-[var(--line)] bg-[var(--panel)] p-5"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs uppercase tracking-[0.3em] text-[var(--muted)]">
                    {item.symbol}
                  </p>
                  <h3 className="mt-2 text-xl font-semibold">等待分析快照</h3>
                </div>
                <span className="rounded-full border border-[var(--line)] px-3 py-1 text-xs uppercase tracking-[0.18em] text-[var(--muted)]">
                  待初始化
                </span>
              </div>
              <p className="mt-4 text-sm leading-7 text-[var(--muted)]">{item.reason}</p>
              <div className="mt-5 grid gap-3 md:grid-cols-2">
                <SummaryNote title="建议操作" body="确认 symbols 表、设置页和历史补全链路已包含该标的。" />
                <SummaryNote title="当前状态" body={formatAnalysisViewStateAction('snapshot_pending')} />
              </div>
            </article>
          ))}
        </div>
      </section>

      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-xs uppercase tracking-[0.32em] text-[var(--muted)]">
              高优先级雷达
            </p>
            <h2 className="mt-2 text-2xl font-semibold">优先查看的实时信号</h2>
          </div>
          <span className="rounded-full border border-[var(--line)] px-3 py-1 text-xs uppercase tracking-[0.18em] text-[var(--muted)]">
            {state.highPrioritySignals.length} 条在线
          </span>
        </div>

        <HighPrioritySignalList
          key={state.highPrioritySignals.map((item) => item.signal_uuid).join(':')}
          items={state.highPrioritySignals}
          emptyMessage="当前没有在线的高优先级信号。"
          previewCount={3}
        />
      </section>

      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-xs uppercase tracking-[0.32em] text-[var(--muted)]">最近信号</p>
            <h2 className="mt-2 text-2xl font-semibold">最新信号列表</h2>
          </div>
        </div>
        <SignalTable items={state.signals} />
      </section>
    </section>
  );
}

function PendingSymbolCard({
  symbol,
  reason,
}: {
  symbol: string;
  reason: string;
}): React.JSX.Element {
  return (
    <article className="rounded-[24px] border border-dashed border-[var(--line)] bg-[var(--panel)] p-5 shadow-[0_16px_50px_rgba(2,8,23,0.16)]">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-[0.3em] text-[var(--muted)]">{symbol}</p>
          <h2 className="mt-2 text-2xl font-semibold">等待环境快照</h2>
        </div>
        <span className="rounded-full border border-[var(--line)] px-3 py-1 text-xs uppercase tracking-[0.24em] text-[var(--muted)]">
          待初始化
        </span>
      </div>
      <p className="mt-5 text-sm leading-7 text-[var(--muted)]">{reason}</p>
      <p className="mt-5 rounded-2xl border border-[var(--line)] bg-[var(--panel-strong)] px-4 py-3 text-sm text-[var(--muted)]">
        {formatAnalysisViewStateAction('snapshot_pending')}
      </p>
    </article>
  );
}

function StatCard({
  label,
  value,
  accent,
}: {
  label: string;
  value: string;
  accent: string;
}): React.JSX.Element {
  return (
    <article className="rounded-[24px] border border-[var(--line)] bg-[var(--panel)] p-5">
      <p className="text-xs uppercase tracking-[0.3em] text-[var(--muted)]">{label}</p>
      <p className={`mt-4 text-4xl font-semibold ${accent}`}>{value}</p>
    </article>
  );
}

function SystemStatusBar({ status }: { status: DashboardStatus }): React.JSX.Element {
  const items = [
    { label: '数据源', value: status.data_source },
    { label: '分析引擎', value: status.analysis },
    { label: 'LLM', value: status.llm },
    { label: '推送', value: status.alert },
  ];

  return (
    <section className="rounded-[24px] border border-[var(--line)] bg-[var(--panel)] p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs uppercase tracking-[0.32em] text-[var(--muted)]">系统状态</p>
          <h2 className="mt-2 text-2xl font-semibold">当前运行概览</h2>
        </div>
        <span className="text-xs uppercase tracking-[0.18em] text-[var(--muted)]">
          检查时间{' '}
          {new Date(status.data_source.checked_at).toLocaleTimeString('zh-CN', {
            timeZone: 'Asia/Shanghai',
          })}
        </span>
      </div>
      <div className="mt-5 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        {items.map((item) => (
          <article
            key={item.label}
            className="rounded-[20px] border border-[var(--line)] bg-[var(--panel-strong)] px-4 py-4"
          >
            <p className="text-xs uppercase tracking-[0.18em] text-[var(--muted)]">{item.label}</p>
            <div className="mt-3 flex items-center gap-2">
              <span
                className={`inline-flex h-2.5 w-2.5 rounded-full ${statusTone(item.value.status)}`}
              />
              <span className="text-sm font-medium text-white">
                {formatDashboardRuntimeStatus(item.value.status)}
              </span>
            </div>
            <p className="mt-3 text-sm leading-6 text-[var(--muted)]">{item.value.detail}</p>
            <p className="mt-3 text-xs leading-5 text-[var(--muted)]/80">
              {buildStatusAction(item.label, item.value.status)}
            </p>
          </article>
        ))}
      </div>
    </section>
  );
}

function DataSourceDiagnosticsPanel({
  diagnostics,
}: {
  diagnostics: DataSourceDiagnostics;
}): React.JSX.Element {
  return (
    <section className="rounded-[24px] border border-[var(--line)] bg-[var(--panel)] p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs uppercase tracking-[0.32em] text-[var(--muted)]">数据源诊断</p>
          <h2 className="mt-2 text-2xl font-semibold">行情连接与刷新追踪</h2>
        </div>
        <span className="rounded-full border border-[var(--line)] px-3 py-1 text-xs uppercase tracking-[0.18em] text-[var(--muted)]">
          {formatDashboardRuntimeStatus(diagnostics.status)}
        </span>
      </div>
      <div className="mt-5 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        <DiagnosticCard label="当前模式" value={formatDataSourceMode(diagnostics.mode)} />
        <DiagnosticCard
          label="WS 连接"
          value={diagnostics.ws_connected ? '已连接' : '未连接'}
        />
        <DiagnosticCard
          label="最新行情年龄"
          value={
            diagnostics.freshness_seconds === null
              ? '暂无'
              : `${Math.floor(diagnostics.freshness_seconds / 60)} 分 ${diagnostics.freshness_seconds % 60} 秒`
          }
        />
        <DiagnosticCard label="重连次数" value={String(diagnostics.reconnect_count)} />
      </div>
      <div className="mt-4 grid gap-3 xl:grid-cols-2">
        <DiagnosticCard
          label="最新 WS 消息"
          value={formatDateTimeMaybe(diagnostics.last_ws_data_time)}
        />
        <DiagnosticCard
          label="最新市场数据"
          value={formatDateTimeMaybe(diagnostics.last_market_data_time)}
        />
        <DiagnosticCard
          label="最近 REST 轮询"
          value={formatDateTimeMaybe(diagnostics.last_rest_poll_time)}
        />
        <DiagnosticCard
          label="信号生成"
          value={diagnostics.paused_signal_generation ? '已暂停' : '正常运行'}
        />
      </div>
      <div className="mt-4 grid gap-3 xl:grid-cols-2">
        <DiagnosticCard
          label="最近 WS 错误"
          value={diagnostics.last_ws_error ?? '暂无'}
          subtle={diagnostics.last_ws_error === null}
        />
        <DiagnosticCard
          label="最近 REST 错误"
          value={diagnostics.last_rest_error ?? '暂无'}
          subtle={diagnostics.last_rest_error === null}
        />
      </div>
      <div className="mt-4 grid gap-3 xl:grid-cols-2">
        <DiagnosticCard
          label="补齐触发原因"
          value={diagnostics.last_backfill_reason ?? '暂无'}
          subtle={diagnostics.last_backfill_reason === null}
        />
        <DiagnosticCard
          label="补齐详情"
          value={
            diagnostics.last_backfill_symbol
              ? `${diagnostics.last_backfill_symbol} ${diagnostics.last_backfill_timeframe ?? ''} · 缺失 ${diagnostics.last_backfill_missing ?? '—'} · 补齐 ${diagnostics.last_backfill_limit ?? '—'}`
              : '暂无'
          }
          subtle={diagnostics.last_backfill_symbol === null}
        />
      </div>
      <div className="mt-4 grid gap-3 xl:grid-cols-2">
        <DiagnosticCard
          label="补齐时间"
          value={formatDateTimeMaybe(diagnostics.last_backfill_time)}
          subtle={!diagnostics.last_backfill_time}
        />
        <DiagnosticCard
          label="补齐触发标的"
          value={
            diagnostics.last_backfill_symbol
              ? `${diagnostics.last_backfill_symbol} ${diagnostics.last_backfill_timeframe ?? ''}`.trim()
              : '暂无'
          }
          subtle={diagnostics.last_backfill_symbol === null}
        />
      </div>
      <p className="mt-4 rounded-[20px] border border-[var(--line)] bg-[var(--panel-strong)] px-4 py-4 text-sm leading-6 text-[var(--muted)]">
        {diagnostics.current_action}
      </p>
    </section>
  );
}

function SummaryNote({
  title,
  body,
}: {
  title: string;
  body: string;
}): React.JSX.Element {
  return (
    <div className="rounded-[20px] border border-[var(--line)] bg-[var(--panel-strong)] px-4 py-4">
      <p className="text-xs uppercase tracking-[0.18em] text-[var(--muted)]">{title}</p>
      <p className="mt-3 text-sm leading-6 text-[var(--muted)]">{body}</p>
    </div>
  );
}

function DiagnosticCard({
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

function statusTone(status: string): string {
  // The dashboard status is a Phase 1 approximation, so we map multiple backend labels into stable UI colors here.
  if (status === 'normal') {
    return 'bg-emerald-400';
  }

  if (status === 'delayed' || status === 'degraded' || status === 'retrying') {
    return 'bg-amber-400';
  }

  return 'bg-rose-400';
}

function buildStatusAction(label: string, status: string): string {
  if (label === '数据源') {
    if (status === 'normal') {
      return '当前数据链路稳定，可继续观察分析与信号刷新。';
    }

    if (status === 'delayed') {
      return '行情更新出现延迟，建议优先核对 analysis 服务日志与 WS 连接状态。';
    }

    return '当前数据链路异常，建议先检查 analysis 是否在线、历史补全是否完成。';
  }

  if (label === '分析引擎') {
    return status === 'normal'
      ? '分析引擎状态正常。'
      : '分析引擎不可用时，首页和标的详情会缺少最新快照。';
  }

  if (label === 'LLM') {
    return status === 'normal'
      ? '当前摘要、裁决与复盘优先走主模型。'
      : '当前会自动回退到备用模型或降级模板。';
  }

  return status === 'normal'
    ? '推送链路状态正常。'
    : '建议检查 Telegram 配置、worker 状态和最近失败记录。';
}

function formatDataSourceMode(mode: string): string {
  if (mode === 'ws') {
    return 'WebSocket';
  }

  if (mode === 'rest_polling') {
    return 'REST 轮询';
  }

  return mode;
}

function formatDateTimeMaybe(value: string | null): string {
  if (!value) {
    return '暂无';
  }

  return new Date(value).toLocaleString('zh-CN', {
    hour12: false,
    timeZone: 'Asia/Shanghai',
  });
}
