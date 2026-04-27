'use client';

import { useEffect, useEffectEvent, useRef, useState } from 'react';

import {
  fetchJobStatus,
  fetchReviewCenterOverview,
  fetchTradeReview,
  invalidateReadCache,
  triggerTradeReview,
} from '@/lib/api';
import {
  formatBusinessText,
  formatConfidenceLevel,
  formatDirection,
  formatJobStatus,
  formatKnowledgeType,
  formatResultLabel,
  formatReviewQuality,
  formatReviewType,
  formatSetupType,
} from '@/lib/labels';
import {
  JobStatusSnapshot,
  PaginatedKnowledge,
  PaginatedTrades,
  PeriodReview,
  TradeReview,
} from '@/lib/types';

interface ReviewCardState {
  review: TradeReview | null;
  job: JobStatusSnapshot | null;
  pending: boolean;
  error: string | null;
}

type ReviewTab = 'trade' | 'period' | 'knowledge';

export function ReviewsClient(): React.JSX.Element {
  const [activeTab, setActiveTab] = useState<ReviewTab>('trade');
  const reloadInFlightRef = useRef(false);
  const queuedReloadRef = useRef(false);
  const [trades, setTrades] = useState<PaginatedTrades>({
    list: [],
    pagination: {
      page: 1,
      page_size: 20,
      total: 0,
    },
  });
  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState<string | null>(null);
  const [reviewStates, setReviewStates] = useState<Record<string, ReviewCardState>>({});
  const [periodReviews, setPeriodReviews] = useState<Record<'weekly' | 'monthly', PeriodReview | null>>({
    weekly: null,
    monthly: null,
  });
  const [knowledgePage, setKnowledgePage] = useState<PaginatedKnowledge>({
    list: [],
    pagination: {
      page: 1,
      page_size: 10,
      total: 0,
    },
  });
  const [lastUpdatedAt, setLastUpdatedAt] = useState<Date | null>(null);

  const loadOverview = useEffectEvent(async (fresh = false): Promise<void> => {
    const overview = await fetchReviewCenterOverview({ fresh });

    setTrades(overview.trades);
    setPeriodReviews({
      weekly: overview.period_reviews.weekly,
      monthly: overview.period_reviews.monthly,
    });
    setKnowledgePage(overview.knowledge);
    setPageError(null);
    setLastUpdatedAt(new Date());
  });

  const scheduleOverviewRefresh = useEffectEvent(async (): Promise<void> => {
    if (reloadInFlightRef.current) {
      queuedReloadRef.current = true;
      return;
    }

    reloadInFlightRef.current = true;
    try {
      await loadOverview(true);
    } finally {
      reloadInFlightRef.current = false;
      if (queuedReloadRef.current) {
        queuedReloadRef.current = false;
        await loadOverview(true);
      }
    }
  });

  useEffect(() => {
    let cancelled = false;

    async function load(): Promise<void> {
      try {
        await loadOverview();
      } catch (error) {
        if (!cancelled) {
          setPageError(error instanceof Error ? error.message : '加载复盘中心失败。');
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
  }, []);

  const pollReviewJob = useEffectEvent(async (tradeUuid: string, jobId: string): Promise<void> => {
    try {
      const snapshot = await fetchJobStatus(jobId);

      setReviewStates((current) => ({
        ...current,
        [tradeUuid]: {
          review: current[tradeUuid]?.review ?? null,
          job: snapshot,
          pending: ['queued', 'running'].includes(snapshot.status),
          error: null,
        },
      }));

      if (snapshot.status === 'success') {
        const review = await fetchTradeReview(tradeUuid, { fresh: true });
        invalidateReadCache('review-center-overview');
        await scheduleOverviewRefresh();

        setReviewStates((current) => ({
          ...current,
          [tradeUuid]: {
            review,
            job: snapshot,
            pending: false,
            error: null,
          },
        }));
      }
    } catch (error) {
      setReviewStates((current) => ({
        ...current,
        [tradeUuid]: {
          review: current[tradeUuid]?.review ?? null,
          job: current[tradeUuid]?.job ?? null,
          pending: false,
          error: error instanceof Error ? error.message : '刷新复盘状态失败。',
        },
      }));
    }
  });

  useEffect(() => {
    const timers = Object.entries(reviewStates)
      .filter(([, state]) => state.job && ['queued', 'running'].includes(state.job.status))
      .map(([tradeUuid, state]) =>
        window.setTimeout(() => {
          // 只在任务仍处于进行态时继续轮询，避免页面级定时器无限增长。
          void pollReviewJob(tradeUuid, state.job!.job_id);
        }, 2000),
      );

    return () => {
      timers.forEach((timer) => window.clearTimeout(timer));
    };
  }, [reviewStates]);

  async function handleTriggerReview(tradeUuid: string): Promise<void> {
    try {
      setReviewStates((current) => ({
        ...current,
        [tradeUuid]: {
          review: current[tradeUuid]?.review ?? null,
          job: current[tradeUuid]?.job ?? null,
          pending: true,
          error: null,
        },
      }));

      const job = await triggerTradeReview(tradeUuid);

      setReviewStates((current) => ({
        ...current,
        [tradeUuid]: {
          review: current[tradeUuid]?.review ?? null,
          job: {
            ...job,
            started_at: null,
            finished_at: null,
          },
          pending: true,
          error: null,
        },
      }));
    } catch (error) {
      setReviewStates((current) => ({
        ...current,
        [tradeUuid]: {
          review: current[tradeUuid]?.review ?? null,
          job: current[tradeUuid]?.job ?? null,
          pending: false,
          error: error instanceof Error ? error.message : '提交复盘任务失败。',
        },
      }));
    }
  }

  return (
    <section className="space-y-6">
      <div className="rounded-[28px] border border-[var(--line)] bg-[var(--panel)] p-5">
        <p className="text-xs uppercase tracking-[0.3em] text-[var(--muted)]">复盘中心</p>
        <h2 className="mt-2 text-3xl font-semibold">交易复盘与知识沉淀</h2>
        <p className="mt-2 max-w-3xl text-sm text-[var(--muted)]">
          当前先开放单笔复盘。你可以对最近交易触发 AI 复盘，查看执行质量、结果质量、关键教训与下一步改进建议。
        </p>
        <p className="mt-3 text-sm text-[var(--muted)]">
          {lastUpdatedAt
            ? `最近刷新时间：${formatTime(lastUpdatedAt)}`
            : '最近刷新时间：暂无'}
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <TabCard
          title="单笔复盘"
          description="已开放，可直接触发异步任务并查看结果。"
          active={activeTab === 'trade'}
          onClick={() => {
            setActiveTab('trade');
          }}
        />
        <TabCard
          title="周/月复盘"
          description="已开放，可查看当前周与当前月的聚合复盘。"
          active={activeTab === 'period'}
          onClick={() => {
            setActiveTab('period');
          }}
        />
        <TabCard
          title="知识库"
          description="已开放，可查看阶段性提炼出的成功模式、风险模式与执行偏差。"
          active={activeTab === 'knowledge'}
          onClick={() => {
            setActiveTab('knowledge');
          }}
        />
      </div>

      {pageError ? (
        <div className="rounded-[24px] border border-rose-400/20 bg-rose-400/10 px-5 py-4 text-sm text-rose-100">
          {pageError}
        </div>
      ) : null}

      {loading ? (
        <div className="rounded-[24px] border border-[var(--line)] bg-[var(--panel)] px-5 py-10 text-center text-[var(--muted)]">
          正在加载最近交易...
        </div>
      ) : activeTab === 'trade' ? (
        trades.list.length === 0 ? (
          <div className="rounded-[24px] border border-dashed border-[var(--line)] bg-[var(--panel)] px-5 py-10 text-center text-[var(--muted)]">
            当前还没有交易记录，因此复盘中心暂无可执行对象。你可以先运行演示数据脚本，快速生成一条可复盘样例。
          </div>
        ) : (
          <div className="space-y-4">
            {trades.list.map((trade) => (
              <ReviewTradeCard
                key={trade.trade_uuid}
                trade={trade}
                state={reviewStates[trade.trade_uuid] ?? null}
                onTrigger={handleTriggerReview}
              />
            ))}
          </div>
        )
      ) : activeTab === 'period' ? (
        <div className="grid gap-4 xl:grid-cols-2">
          <PeriodReviewCard review={periodReviews.weekly} />
          <PeriodReviewCard review={periodReviews.monthly} />
        </div>
      ) : (
        <KnowledgeTab page={knowledgePage} />
      )}
    </section>
  );
}

function ReviewTradeCard({
  trade,
  state,
  onTrigger,
}: {
  trade: PaginatedTrades['list'][number];
  state: ReviewCardState | null;
  onTrigger: (tradeUuid: string) => Promise<void>;
}): React.JSX.Element {
  return (
    <article className="rounded-[28px] border border-[var(--line)] bg-[var(--panel)] p-5">
      <div className="flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between">
        <div>
          <p className="text-xs uppercase tracking-[0.26em] text-[var(--muted)]">
            {trade.symbol} · {formatDirection(trade.direction)}
          </p>
          <h3 className="mt-2 text-2xl font-semibold">{formatResultLabel(trade.result_label)}</h3>
          <p className="mt-2 [font-family:var(--font-mono)] text-xs text-[var(--muted)]">
            {trade.trade_uuid}
          </p>
        </div>
        <div className="flex flex-col items-start gap-3 xl:items-end">
          <button
            type="button"
            onClick={() => {
              void onTrigger(trade.trade_uuid);
            }}
            disabled={state?.pending === true || !trade.result_label}
            className="rounded-full border border-[var(--bull)] bg-[var(--bull)]/12 px-5 py-3 text-sm font-medium text-white transition disabled:cursor-not-allowed disabled:opacity-50"
          >
            {state?.pending ? '复盘生成中...' : '生成复盘'}
          </button>
          <span className="rounded-full border border-[var(--line)] px-3 py-1 text-xs uppercase tracking-[0.16em] text-[var(--muted)]">
            {formatJobStatus(state?.job?.status ?? 'idle')}
          </span>
        </div>
      </div>

      <div className="mt-5 grid gap-4 md:grid-cols-4">
        <ReviewMetric label="入场价" value={trade.entry_price ?? '—'} />
        <ReviewMetric label="出场价" value={trade.exit_price ?? '—'} />
        <ReviewMetric label="盈亏%" value={trade.pnl_percent ?? '—'} />
        <ReviewMetric label="实际 RR" value={trade.rr_realized ?? '—'} />
      </div>

      {state?.error ? (
        <div className="mt-4 rounded-[20px] border border-rose-400/20 bg-rose-400/10 px-4 py-3 text-sm text-rose-100">
          {state.error}
        </div>
      ) : null}

      {state?.review ? (
        <div className="mt-5 grid gap-4 xl:grid-cols-[0.9fr_1.1fr]">
          <div className="space-y-4">
            <ReviewPanel title="评级">
              <div className="grid gap-3 md:grid-cols-2">
                <ReviewMetric
                  label="执行质量"
                  value={formatReviewQuality(state.review.execution_quality)}
                />
                <ReviewMetric
                  label="结果质量"
                  value={formatReviewQuality(state.review.outcome_quality)}
                />
              </div>
            </ReviewPanel>
            <ReviewPanel title="关键教训">
              <p className="text-sm leading-7 text-[var(--muted)]">
                {formatBusinessText(state.review.key_lesson)}
              </p>
            </ReviewPanel>
            <ReviewPanel title="标签">
              <div className="flex flex-wrap gap-2">
                {state.review.tags.map((tag) => (
                  <span
                    key={tag}
                    className="rounded-full border border-[var(--line)] px-3 py-1 text-xs uppercase tracking-[0.16em] text-[var(--muted)]"
                  >
                    {formatBusinessText(tag)}
                  </span>
                ))}
              </div>
            </ReviewPanel>
          </div>
          <div className="space-y-4">
            <ReviewPanel title="AI 摘要">
              <p className="text-sm leading-7 text-[var(--muted)]">
                {formatBusinessText(state.review.review_summary)}
              </p>
            </ReviewPanel>
            <ReviewPanel title="模型有效性">
              <p className="text-sm leading-7 text-[var(--muted)]">
                {formatBusinessText(state.review.model_effectiveness)}
              </p>
            </ReviewPanel>
            <ReviewPanel title="下次建议">
              <p className="text-sm leading-7 text-[var(--muted)]">
                {formatBusinessText(state.review.next_time_suggestion)}
              </p>
            </ReviewPanel>
          </div>
        </div>
      ) : (
        <div className="mt-5 rounded-[20px] border border-dashed border-[var(--line)] px-4 py-5 text-sm text-[var(--muted)]">
          这笔交易还没有复盘结果。关闭交易后可以在这里触发 AI 复盘。
        </div>
      )}
    </article>
  );
}

function TabCard({
  title,
  description,
  active = false,
  onClick,
}: {
  title: string;
  description: string;
  active?: boolean;
  onClick?: () => void;
}): React.JSX.Element {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-[24px] border p-5 ${
        active
          ? 'border-[var(--bull)] bg-[var(--bull)]/8'
          : 'border-[var(--line)] bg-[var(--panel)]'
      }`}
    >
      <p className="text-sm font-medium text-white">{title}</p>
      <p className="mt-2 text-sm leading-6 text-[var(--muted)]">{description}</p>
    </button>
  );
}

function formatTime(value: Date): string {
  return value.toLocaleString('zh-CN', {
    hour12: false,
    timeZone: 'Asia/Shanghai',
  });
}

function PeriodReviewCard({
  review,
}: {
  review: PeriodReview | null;
}): React.JSX.Element {
  if (!review) {
    return (
      <div className="rounded-[28px] border border-dashed border-[var(--line)] bg-[var(--panel)] px-5 py-10 text-center text-[var(--muted)]">
        当前周期还没有可用复盘。
      </div>
    );
  }

  return (
    <article className="rounded-[28px] border border-[var(--line)] bg-[var(--panel)] p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs uppercase tracking-[0.26em] text-[var(--muted)]">
            {formatReviewType(review.review_type)}
          </p>
          <h3 className="mt-2 text-2xl font-semibold">{formatPeriodRange(review)}</h3>
        </div>
        <span className="rounded-full border border-[var(--line)] px-3 py-1 text-xs uppercase tracking-[0.16em] text-[var(--muted)]">
          {review.review_status === 'completed' ? '已完成' : '待补跑'}
        </span>
      </div>

      <div className="mt-5 grid gap-4 md:grid-cols-3">
        <ReviewMetric label="总交易数" value={String(review.total_trades)} />
        <ReviewMetric label="胜率" value={formatRate(review.win_rate)} />
        <ReviewMetric label="平均 RR" value={review.avg_rr ?? '暂无'} />
      </div>

      <div className="mt-5 grid gap-4 xl:grid-cols-2">
        <ReviewPanel title="周期摘要">
          <div className="space-y-3 text-sm leading-7 text-[var(--muted)]">
            <p>{formatBusinessText(review.summary.overview)}</p>
            <p>{formatBusinessText(review.summary.strongest_edge)}</p>
            <p>{formatBusinessText(review.summary.weakest_edge)}</p>
          </div>
        </ReviewPanel>
        <ReviewPanel title="模型表现">
          <div className="grid gap-3 md:grid-cols-2">
            <ReviewMetric
              label="最佳模型"
              value={review.best_setup_type ? formatSetupType(review.best_setup_type) : '暂无'}
            />
            <ReviewMetric
              label="最弱模型"
              value={review.worst_setup_type ? formatSetupType(review.worst_setup_type) : '暂无'}
            />
          </div>
        </ReviewPanel>
      </div>

      <div className="mt-5 grid gap-4 xl:grid-cols-2">
        <ReviewPanel title="高风险模式">
          <ListBlock items={review.high_risk_patterns} emptyText="暂无高风险模式。" />
        </ReviewPanel>
        <ReviewPanel title="执行偏差">
          <ListBlock items={review.execution_biases} emptyText="暂无明显执行偏差。" />
        </ReviewPanel>
      </div>
    </article>
  );
}

function KnowledgeTab({ page }: { page: PaginatedKnowledge }): React.JSX.Element {
  if (page.list.length === 0) {
    return (
      <div className="rounded-[24px] border border-dashed border-[var(--line)] bg-[var(--panel)] px-5 py-10 text-center text-[var(--muted)]">
        当前还没有可展示的知识条目。先生成周/月复盘后，系统会异步提炼并沉淀到这里。
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="grid gap-4 md:grid-cols-3">
        <ReviewMetric label="知识条目" value={String(page.pagination.total)} />
        <ReviewMetric
          label="成功模式"
          value={String(
            page.list.filter((item) => item.knowledge_type === 'success_pattern').length,
          )}
        />
        <ReviewMetric
          label="高风险/偏差"
          value={String(
            page.list.filter((item) =>
              ['high_risk_pattern', 'execution_bias', 'failure_pattern'].includes(
                item.knowledge_type,
              ),
            ).length,
          )}
        />
      </div>

      {page.list.map((entry) => (
        <KnowledgeCard key={entry.id} entry={entry} />
      ))}
    </div>
  );
}

function KnowledgeCard({
  entry,
}: {
  entry: PaginatedKnowledge['list'][number];
}): React.JSX.Element {
  return (
    <article className="rounded-[28px] border border-[var(--line)] bg-[var(--panel)] p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs uppercase tracking-[0.26em] text-[var(--muted)]">
            {formatKnowledgeType(entry.knowledge_type)}
            {entry.setup_type ? ` · ${formatSetupType(entry.setup_type)}` : ''}
          </p>
          <h3 className="mt-2 text-2xl font-semibold">{entry.title}</h3>
        </div>
        <span className="rounded-full border border-[var(--line)] px-3 py-1 text-xs uppercase tracking-[0.16em] text-[var(--muted)]">
          {formatConfidenceLevel(entry.confidence_level)}
        </span>
      </div>

      <div className="mt-5 grid gap-4 md:grid-cols-3">
        <ReviewMetric label="样本数" value={String(entry.sample_size)} />
        <ReviewMetric label="胜率" value={formatRate(entry.win_rate)} />
        <ReviewMetric label="来源复盘" value={String(entry.source_review_ids.length)} />
      </div>

      <div className="mt-5 grid gap-4 xl:grid-cols-2">
        <ReviewPanel title="知识摘要">
          <p className="text-sm leading-7 text-[var(--muted)]">
            {formatBusinessText(entry.summary)}
          </p>
        </ReviewPanel>
        <ReviewPanel title="适用环境">
          <p className="text-sm leading-7 text-[var(--muted)]">
            {entry.market_condition
              ? formatBusinessText(entry.market_condition)
              : '未限定，需结合当前环境人工判断。'}
          </p>
        </ReviewPanel>
      </div>

      <div className="mt-5 grid gap-4 xl:grid-cols-3">
        <ReviewPanel title="成功特征">
          <p className="text-sm leading-7 text-[var(--muted)]">
            {entry.success_pattern ? formatBusinessText(entry.success_pattern) : '暂无'}
          </p>
        </ReviewPanel>
        <ReviewPanel title="失败特征">
          <p className="text-sm leading-7 text-[var(--muted)]">
            {entry.failure_pattern ? formatBusinessText(entry.failure_pattern) : '暂无'}
          </p>
        </ReviewPanel>
        <ReviewPanel title="建议动作">
          <p className="text-sm leading-7 text-[var(--muted)]">
            {entry.suggested_action ? formatBusinessText(entry.suggested_action) : '暂无'}
          </p>
        </ReviewPanel>
      </div>
    </article>
  );
}

function ReviewMetric({ label, value }: { label: string; value: string }): React.JSX.Element {
  return (
    <div className="rounded-[20px] border border-[var(--line)] bg-[var(--panel-strong)] px-4 py-4">
      <p className="text-xs uppercase tracking-[0.22em] text-[var(--muted)]">{label}</p>
      <p className="mt-2 text-lg font-semibold text-white">{value}</p>
    </div>
  );
}

function ReviewPanel({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}): React.JSX.Element {
  return (
    <section className="rounded-[20px] border border-[var(--line)] bg-[var(--panel-strong)] px-4 py-4">
      <p className="text-xs uppercase tracking-[0.22em] text-[var(--muted)]">{title}</p>
      <div className="mt-3">{children}</div>
    </section>
  );
}

function ListBlock({
  items,
  emptyText,
}: {
  items: string[];
  emptyText: string;
}): React.JSX.Element {
  if (items.length === 0) {
    return <p className="text-sm leading-7 text-[var(--muted)]">{emptyText}</p>;
  }

  return (
    <div className="space-y-2 text-sm leading-7 text-[var(--muted)]">
      {items.map((item) => (
        <p key={item}>- {formatBusinessText(item)}</p>
      ))}
    </div>
  );
}

function formatPeriodRange(review: PeriodReview): string {
  const start = new Date(review.period_start).toLocaleDateString('zh-CN', {
    timeZone: 'Asia/Shanghai',
  });
  const end = new Date(review.period_end).toLocaleDateString('zh-CN', {
    timeZone: 'Asia/Shanghai',
  });

  return `${start} - ${end}`;
}

function formatRate(value: string | null): string {
  if (!value) {
    return '暂无';
  }

  return `${Math.round(Number(value) * 100)}%`;
}
