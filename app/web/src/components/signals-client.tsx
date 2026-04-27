'use client';

import { startTransition, useEffect, useEffectEvent, useRef, useState } from 'react';

import {
  fetchJobStatus,
  fetchSignalCenterOverview,
  recalculateSignals,
} from '@/lib/api';
import {
  formatJobStatus,
  formatPipelineStage,
  formatSetupType,
  formatSignalStatus,
} from '@/lib/labels';
import {
  HighPrioritySignal,
  JobStatusSnapshot,
  PaginatedSignals,
  SymbolOption,
} from '@/lib/types';
import { useSignalFilterStore } from '@/stores/signal-filter-store';

import { SignalTable } from './signal-table';
import { HighPrioritySignalList } from './high-priority-signal-list';
import { SelectField } from './ui/select-field';

const statusOptions = [
  { label: '全部', value: '' },
  { label: '观察中', value: 'watching' },
  { label: '已失效', value: 'invalidated' },
  { label: '已推送', value: 'pushed' },
];

export function SignalsClient(): React.JSX.Element {
  const { symbol, status, setStatus, setSymbol } = useSignalFilterStore();
  const reloadInFlightRef = useRef(false);
  const queuedReloadRef = useRef(false);
  const [data, setData] = useState<PaginatedSignals>({
    list: [],
    pagination: {
      page: 1,
      page_size: 20,
      total: 0,
    },
  });
  const [highPrioritySignals, setHighPrioritySignals] = useState<HighPrioritySignal[]>([]);
  const [activeSymbols, setActiveSymbols] = useState<SymbolOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [recalculateSymbol, setRecalculateSymbol] = useState('BTCUSDT');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [jobSnapshot, setJobSnapshot] = useState<JobStatusSnapshot | null>(null);
  const [jobError, setJobError] = useState<string | null>(null);
  const [lastUpdatedAt, setLastUpdatedAt] = useState<Date | null>(null);

  const loadSignalsPage = useEffectEvent(async (fresh = false): Promise<void> => {
    const overview = await fetchSignalCenterOverview({
      page_size: 20,
      symbol: symbol || undefined,
      status: status || undefined,
    }, { fresh });

    setData(overview.signals);
    setHighPrioritySignals(overview.high_priority_signals);
    setError(null);
    setLastUpdatedAt(new Date());
  });

  const scheduleSignalsRefresh = useEffectEvent(async (): Promise<void> => {
    if (reloadInFlightRef.current) {
      queuedReloadRef.current = true;
      return;
    }

    reloadInFlightRef.current = true;
    try {
      await loadSignalsPage(true);
    } finally {
      reloadInFlightRef.current = false;
      if (queuedReloadRef.current) {
        queuedReloadRef.current = false;
        await loadSignalsPage(true);
      }
    }
  });

  const symbolOptions = activeSymbols.map((item) => item.symbol);

  useEffect(() => {
    let cancelled = false;

    async function load(): Promise<void> {
      try {
        setLoading(true);
        const overview = await fetchSignalCenterOverview({
          page_size: 20,
          symbol: symbol || undefined,
          status: status || undefined,
        });

        if (!cancelled) {
          setActiveSymbols(overview.active_symbols);
          setData(overview.signals);
          setHighPrioritySignals(overview.high_priority_signals);
          if (overview.active_symbols.length > 0) {
            setRecalculateSymbol((current) =>
              overview.active_symbols.some((item) => item.symbol === current)
                ? current
                : overview.active_symbols[0].symbol,
            );
          }
          setError(null);
          setLastUpdatedAt(new Date());
        }
      } catch (fetchError) {
        if (!cancelled) {
          setError(fetchError instanceof Error ? fetchError.message : '加载信号列表失败。');
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void load();

    return () => {
      cancelled = true;
    };
  }, [status, symbol]);

  const pollJob = useEffectEvent(async (jobId: string): Promise<void> => {
    try {
      const snapshot = await fetchJobStatus(jobId);

      setJobSnapshot(snapshot);
      setJobError(null);

      // Refresh both data regions after a successful job so the page reflects the newest analysis output.
      if (snapshot.status === 'success') {
        await scheduleSignalsRefresh();
      }
    } catch (pollError) {
      setJobError(pollError instanceof Error ? pollError.message : '刷新任务状态失败。');
    }
  });

  useEffect(() => {
    if (!jobSnapshot) {
      return;
    }

    if (!['queued', 'running'].includes(jobSnapshot.status)) {
      return;
    }

    // Keep polling only while the backend job is still progressing; terminal states stop the loop.
    const timer = window.setTimeout(() => {
      void pollJob(jobSnapshot.job_id);
    }, 2000);

    return () => {
      window.clearTimeout(timer);
    };
  }, [jobSnapshot]);

  async function handleRecalculate(): Promise<void> {
    try {
      setIsSubmitting(true);
      setJobError(null);

      const queuedJob = await recalculateSignals(recalculateSymbol);

      setJobSnapshot({
        ...queuedJob,
        started_at: null,
        finished_at: null,
      });
    } catch (submitError) {
      setJobError(
        submitError instanceof Error ? submitError.message : '提交重算任务失败。',
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  const isJobActive = jobSnapshot
    ? ['queued', 'running'].includes(jobSnapshot.status)
    : false;

  return (
    <section className="space-y-6">
      <div className="rounded-[28px] border border-[var(--line)] bg-[var(--panel)] p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="text-xs uppercase tracking-[0.3em] text-[var(--muted)]">信号中心</p>
            <h2 className="mt-2 text-3xl font-semibold">筛选当前信号池</h2>
            <p className="mt-2 text-sm text-[var(--muted)]">
              {lastUpdatedAt
                ? `最近刷新时间：${formatTime(lastUpdatedAt)}`
                : '最近刷新时间：暂无'}
            </p>
          </div>
          <div className="flex flex-col gap-3 sm:flex-row">
            <SelectField
              value={symbol}
              onChange={(event) => {
                startTransition(() => {
                  setSymbol(event.target.value);
                });
              }}
              className="min-w-[148px]"
            >
              <option value="">全部标的</option>
              {symbolOptions.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </SelectField>
            <div className="flex flex-wrap gap-2">
              {statusOptions.map((option) => (
                <button
                  key={option.value || 'all'}
                  type="button"
                  onClick={() => {
                    startTransition(() => {
                      setStatus(option.value);
                    });
                  }}
                  className={`rounded-full border px-4 py-2 text-sm transition ${
                    status === option.value
                      ? 'border-[var(--bull)] bg-[var(--bull)]/10 text-white'
                      : 'border-[var(--line)] text-[var(--muted)] hover:text-white'
                  }`}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className="grid gap-4 xl:grid-cols-[1.1fr_0.9fr]">
        {jobSnapshot?.status === 'success' && jobSnapshot.result ? (
          <div className="rounded-[28px] border border-[var(--line)] bg-[var(--panel)] p-5 xl:col-span-2">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs uppercase tracking-[0.22em] text-[var(--muted)]">
                  最近一次分析结果摘要
                </p>
                <h3 className="mt-2 text-2xl font-semibold">
                  {jobSnapshot.result.has_candidate ? '已产出候选信号' : '未触发信号'}
                </h3>
              </div>
              <span className="rounded-full border border-[var(--line)] px-3 py-1 text-xs uppercase tracking-[0.16em] text-[var(--muted)]">
                {formatPipelineStage(jobSnapshot.result.pipeline_stage)}
              </span>
            </div>
            <div className="mt-4 grid gap-3 md:grid-cols-4">
              <JobMetric
                label="目标标的"
                value={jobSnapshot.result.symbol ?? recalculateSymbol}
              />
              <JobMetric
                label="环境标签"
                value={jobSnapshot.result.environment_label ?? '暂无'}
              />
              <JobMetric
                label="候选模型"
                value={
                  jobSnapshot.result.setup_type
                    ? formatSetupType(jobSnapshot.result.setup_type)
                    : '未命中'
                }
              />
              <JobMetric
                label="最终评分"
                value={jobSnapshot.result.final_score ?? '暂无'}
              />
            </div>
          </div>
        ) : null}
        <article className="rounded-[28px] border border-[var(--line)] bg-[var(--panel)] p-5">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <p className="text-xs uppercase tracking-[0.3em] text-[var(--muted)]">
                手动重算
              </p>
              <h3 className="mt-2 text-2xl font-semibold">触发新的分析任务</h3>
              <p className="mt-2 max-w-2xl text-sm text-[var(--muted)]">
                为选中的标的提交一次后端重算任务，并在信号中心内直接跟踪执行进度。
              </p>
            </div>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <SelectField
                value={recalculateSymbol}
                onChange={(event) => {
                  setRecalculateSymbol(event.target.value);
                }}
                className="min-w-[160px] sm:min-w-[176px]"
              >
                {symbolOptions.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </SelectField>
              <button
                type="button"
                onClick={() => {
                  void handleRecalculate();
                }}
                disabled={isSubmitting || isJobActive}
                className="inline-flex min-w-[132px] items-center justify-center whitespace-nowrap rounded-2xl border border-[var(--bull)] bg-[var(--bull)]/12 px-4 py-3 text-sm font-medium text-white transition hover:bg-[var(--bull)]/16 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {isSubmitting ? '提交中...' : isJobActive ? '任务执行中...' : '开始重算'}
              </button>
            </div>
          </div>

          <div className="mt-5 grid gap-4 md:grid-cols-3">
            <JobMetric label="目标标的" value={recalculateSymbol} />
            <JobMetric label="最近任务" value={jobSnapshot?.job_id ?? '暂无'} mono />
            <JobMetric
              label="任务状态"
              value={formatJobStatus(jobSnapshot?.status ?? 'idle')}
              accentClass={getJobStatusAccent(jobSnapshot?.status)}
            />
          </div>

          <div className="mt-4 rounded-[20px] border border-[var(--line)] bg-[var(--panel-strong)] px-4 py-4 text-sm text-[var(--muted)]">
            {renderJobMessage(jobSnapshot)}
          </div>

          {jobError ? (
            <div className="mt-4 rounded-[20px] border border-rose-400/20 bg-rose-400/10 px-4 py-3 text-sm text-rose-100">
              {jobError}
            </div>
          ) : null}
        </article>

        <article className="rounded-[28px] border border-[var(--line)] bg-[var(--panel)] p-5">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-xs uppercase tracking-[0.3em] text-[var(--muted)]">
                当前高优先级
              </p>
              <h3 className="mt-2 text-2xl font-semibold">值得优先关注的信号</h3>
            </div>
            <span className="rounded-full border border-[var(--line)] px-3 py-1 text-xs uppercase tracking-[0.18em] text-[var(--muted)]">
              {highPrioritySignals.length} 条在线
            </span>
          </div>

          <div className="mt-5">
            <HighPrioritySignalList
              key={highPrioritySignals.map((item) => item.signal_uuid).join(':')}
              items={highPrioritySignals}
              emptyMessage="当前筛选条件下没有高优先级信号。这通常表示系统运行正常，但真实行情暂未满足优先关注条件。"
              previewCount={4}
              layout="compact"
            />
          </div>
        </article>
      </div>

      {error ? (
        <div className="rounded-[24px] border border-rose-400/20 bg-rose-400/10 px-5 py-4 text-sm text-rose-100">
          {error}
        </div>
      ) : null}

      <div className="grid gap-4 md:grid-cols-3">
        <MetricTile label="当前显示" value={String(data.list.length)} />
        <MetricTile label="信号总数" value={String(data.pagination.total)} />
        <MetricTile label="状态筛选" value={status ? formatSignalStatus(status) : '全部'} />
      </div>

      {loading ? (
        <div className="rounded-[24px] border border-[var(--line)] bg-[var(--panel)] px-5 py-10 text-center text-[var(--muted)]">
          正在加载信号列表...
        </div>
      ) : (
        data.list.length === 0 ? (
          <div className="rounded-[24px] border border-dashed border-[var(--line)] bg-[var(--panel)] px-5 py-10 text-center text-[var(--muted)]">
            当前筛选条件下没有活动信号。若你想验证整条链路，可以运行演示数据脚本生成一组 BTC / ETH 示例信号。
          </div>
        ) : (
          <SignalTable items={data.list} />
        )
      )}
    </section>
  );
}

function MetricTile({ label, value }: { label: string; value: string }): React.JSX.Element {
  return (
    <article className="rounded-[24px] border border-[var(--line)] bg-[var(--panel)] p-5">
      <p className="text-xs uppercase tracking-[0.3em] text-[var(--muted)]">{label}</p>
      <p className="mt-3 text-3xl font-semibold">{value}</p>
    </article>
  );
}

function JobMetric({
  label,
  value,
  mono = false,
  accentClass = 'text-white',
}: {
  label: string;
  value: string;
  mono?: boolean;
  accentClass?: string;
}): React.JSX.Element {
  return (
    <article className="rounded-[20px] border border-[var(--line)] bg-[var(--panel-strong)] p-4">
      <p className="text-xs uppercase tracking-[0.28em] text-[var(--muted)]">{label}</p>
      <p
        className={`mt-3 text-lg font-semibold ${accentClass} ${
          mono ? '[font-family:var(--font-mono)] text-sm' : ''
        }`}
      >
        {value}
      </p>
    </article>
  );
}

function getJobStatusAccent(status?: JobStatusSnapshot['status']): string {
  if (status === 'success') {
    return 'text-emerald-300';
  }

  if (status === 'failed') {
    return 'text-rose-300';
  }

  if (status === 'queued' || status === 'running') {
    return 'text-amber-200';
  }

  return 'text-white';
}

function renderJobMessage(jobSnapshot: JobStatusSnapshot | null): string {
  if (!jobSnapshot) {
    return '当前还没有提交过重算任务。';
  }

  if (jobSnapshot.status === 'queued') {
    return `任务 ${jobSnapshot.job_id} 已进入队列，正在等待 worker 处理。`;
  }

  if (jobSnapshot.status === 'running') {
    return `任务 ${jobSnapshot.job_id} 正在执行，完成后页面会自动刷新。`;
  }

  if (jobSnapshot.status === 'success') {
    if (jobSnapshot.result && !jobSnapshot.result.has_candidate) {
      return `任务 ${jobSnapshot.job_id} 已成功完成，但当前行情未命中信号条件。你仍然可以查看本次分析阶段与环境结果。`;
    }

    if (jobSnapshot.result?.has_candidate) {
      return `任务 ${jobSnapshot.job_id} 已成功完成，并产出新的候选信号。页面数据也已刷新。`;
    }

    return `任务 ${jobSnapshot.job_id} 已成功完成，页面数据也已刷新。`;
  }

  if (jobSnapshot.failed_reason) {
    return `任务 ${jobSnapshot.job_id} 执行失败：${jobSnapshot.failed_reason}`;
  }

  return `任务 ${jobSnapshot.job_id} 执行失败。你可以查看后端日志后重新提交一次重算。`;
}

function formatTime(value: Date): string {
  return value.toLocaleString('zh-CN', {
    hour12: false,
    timeZone: 'Asia/Shanghai',
  });
}
