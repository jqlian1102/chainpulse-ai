'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';

import {
  fetchSignalDetail,
  fetchSignalEvents,
  fetchTradeExecutionPreview,
  skipSignal,
} from '@/lib/api';
import {
  formatAlignmentStatus,
  formatContextLabel,
  formatDirection,
  formatEnvironmentLabel,
  formatExecutionMode,
  formatEventType,
  formatEventPayloadKey,
  formatJudgeLabel,
  formatLlmRunStatus,
  formatNoTradeReason,
  formatPositionHint,
  formatResultLabel,
  formatRiskFlag,
  formatScoreItem,
  formatScoreSource,
  formatSetupType,
  formatSignalStatus,
} from '@/lib/labels';
import { SignalDetail, SignalEvent, TradeExecutionPlan } from '@/lib/types';

interface SignalDetailClientProps {
  signalUuid: string;
}

interface SignalDetailState {
  detail: SignalDetail | null;
  events: SignalEvent[];
  executionPlan: TradeExecutionPlan | null;
  executionPlanError: string | null;
  loading: boolean;
  error: string | null;
}

interface SignalDetailPayload {
  detail: SignalDetail;
  events: SignalEvent[];
  executionPlan: TradeExecutionPlan | null;
  executionPlanError: string | null;
}

async function loadSignalDetailPayload(
  signalUuid: string,
  options?: { fresh?: boolean },
): Promise<SignalDetailPayload> {
  const [detail, events] = await Promise.all([
    fetchSignalDetail(signalUuid, options),
    fetchSignalEvents(signalUuid, options),
  ]);
  let executionPlan: TradeExecutionPlan | null = null;
  let executionPlanError: string | null = null;

  try {
    executionPlan = await fetchTradeExecutionPreview(signalUuid);
  } catch (error) {
    executionPlanError =
      error instanceof Error ? error.message : '加载信号建议失败。';
  }

  return {
    detail,
    events,
    executionPlan,
    executionPlanError,
  };
}

export function SignalDetailClient({
  signalUuid,
}: SignalDetailClientProps): React.JSX.Element {
  const [state, setState] = useState<SignalDetailState>({
    detail: null,
    events: [],
    executionPlan: null,
    executionPlanError: null,
    loading: true,
    error: null,
  });
  const [skipPending, setSkipPending] = useState(false);
  const [skipError, setSkipError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function load(): Promise<void> {
      try {
        const payload = await loadSignalDetailPayload(signalUuid);

        if (!cancelled) {
          setState({
            detail: payload.detail,
            events: payload.events,
            executionPlan: payload.executionPlan,
            executionPlanError: payload.executionPlanError,
            loading: false,
            error: null,
          });
        }
      } catch (error) {
        if (!cancelled) {
          setState({
            detail: null,
            events: [],
            executionPlan: null,
            executionPlanError: null,
            loading: false,
            error: error instanceof Error ? error.message : '加载信号详情失败。',
          });
        }
      }
    }

    void load();

    return () => {
      cancelled = true;
    };
  }, [signalUuid]);

  const riskFlags = useMemo(() => state.detail?.risk_flags ?? [], [state.detail?.risk_flags]);
  const priorityExplanation = useMemo(
    () =>
      state.detail
        ? buildPriorityExplanation(state.detail, state.executionPlan, riskFlags)
        : null,
    [riskFlags, state.detail, state.executionPlan],
  );

  async function handleSkip(): Promise<void> {
    if (!state.detail || state.detail.signal_status !== 'watching') {
      return;
    }

    setSkipPending(true);
    setSkipError(null);

    try {
      await skipSignal(signalUuid);
      // Skip mutates both the signal row and the lifecycle timeline, so we refresh both sources together.
      const payload = await loadSignalDetailPayload(signalUuid, { fresh: true });
      setState((current) => ({
        ...current,
        detail: payload.detail,
        events: payload.events,
        executionPlan: payload.executionPlan,
        executionPlanError: payload.executionPlanError,
        loading: false,
        error: null,
      }));
    } catch (error) {
      setSkipError(error instanceof Error ? error.message : '跳过信号失败。');
    } finally {
      setSkipPending(false);
    }
  }

  if (state.loading) {
    return (
      <section className="rounded-[28px] border border-[var(--line)] bg-[var(--panel)] px-6 py-14 text-center text-[var(--muted)]">
        正在加载信号详情...
      </section>
    );
  }

  if (state.error || !state.detail) {
    return (
      <section className="space-y-4">
        <Link
          href="/signals"
          className="inline-flex rounded-full border border-[var(--line)] px-4 py-2 text-sm text-[var(--muted)] transition hover:border-[var(--bull)] hover:text-white"
        >
          返回信号中心
        </Link>
        <div className="rounded-[28px] border border-rose-400/20 bg-rose-400/10 px-6 py-10 text-sm text-rose-100">
          {state.error ?? '当前无法获取信号详情。'}
        </div>
      </section>
    );
  }

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <Link
            href="/signals"
            className="inline-flex rounded-full border border-[var(--line)] px-4 py-2 text-sm text-[var(--muted)] transition hover:border-[var(--bull)] hover:text-white"
          >
            返回信号中心
          </Link>
          <p className="mt-4 text-xs uppercase tracking-[0.32em] text-[var(--muted)]">
            信号详情
          </p>
          <h2 className="mt-2 text-3xl font-semibold">
            {state.detail.symbol} · {formatSetupType(state.detail.setup_type)}
          </h2>
          <p className="mt-2 [font-family:var(--font-mono)] text-xs text-[var(--muted)]">
            {state.detail.signal_uuid}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <StatusPill label={formatDirection(state.detail.direction)} />
          <StatusPill label={formatSignalStatus(state.detail.signal_status)} />
          <StatusPill label={formatEnvironmentLabel(state.detail.environment_label)} />
        </div>
      </div>

      <div className="grid gap-4 xl:grid-cols-[1.1fr_0.9fr]">
        <section className="space-y-4">
          <Panel title="信号操作" eyebrow="生命周期">
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => {
                  void handleSkip();
                }}
                disabled={skipPending || state.detail.signal_status !== 'watching'}
                className="inline-flex rounded-full border border-rose-400/30 bg-rose-400/10 px-4 py-2 text-sm font-medium text-rose-100 transition hover:border-rose-300/50 hover:bg-rose-400/20 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {skipPending ? '跳过中...' : '跳过信号'}
              </button>
              <p className="text-sm text-[var(--muted)]">
                {/* Only watching signals are user-skippable by the documented lifecycle. */}
                {state.detail.signal_status === 'watching'
                  ? '当前信号仍在观察阶段，可以手动跳过。'
                  : '只有处于观察中的信号才允许跳过。'}
              </p>
            </div>
            {skipError ? (
              <div className="rounded-[20px] border border-rose-400/20 bg-rose-400/10 px-4 py-4 text-sm text-rose-100">
                {skipError}
              </div>
            ) : null}
          </Panel>

          <Panel title="信号建议预览" eyebrow="系统建议">
            {state.executionPlan ? (
              <div className="space-y-4">
                <div className="grid gap-4 md:grid-cols-2">
                  <KeyValue
                    label="建议模式"
                    value={formatExecutionMode(state.executionPlan.execution_mode)}
                  />
                  <KeyValue
                    label="当前结论"
                    value={state.executionPlan.can_execute ? '满足建议条件' : '暂不建议关注'}
                  />
                  <KeyValue label="建议关注价" value={state.executionPlan.suggested_entry_price} />
                  <KeyValue
                    label="建议仓位"
                    value={formatPositionHint(state.executionPlan.recommended_position_hint)}
                  />
                  <KeyValue label="预估 RR" value={state.executionPlan.rr_estimate} />
                  <KeyValue label="有效截止" value={state.executionPlan.expires_at ?? '暂无'} />
                </div>

                <ExecutionList
                  title="阻断原因"
                  tone="danger"
                  items={state.executionPlan.blockers}
                  emptyText="当前没有程序侧拦截项。"
                />
                <ExecutionList
                  title="风险提醒"
                  tone="default"
                  items={state.executionPlan.warnings}
                  emptyText="当前没有额外风险提醒。"
                />
              </div>
            ) : state.executionPlanError ? (
              <div className="rounded-[20px] border border-rose-400/20 bg-rose-400/10 px-4 py-4 text-sm text-rose-100">
                {state.executionPlanError}
              </div>
            ) : (
              <div className="rounded-[20px] border border-dashed border-[var(--line)] px-4 py-5 text-sm text-[var(--muted)]">
                当前没有可展示的信号建议。
              </div>
            )}
          </Panel>

          <Panel title="基础信息" eyebrow="上下文">
            <div className="grid gap-4 md:grid-cols-2">
              <KeyValue label="一致性" value={formatAlignmentStatus(state.detail.alignment_status)} />
              <KeyValue label="环境" value={formatEnvironmentLabel(state.detail.environment_label)} />
              <KeyValue label="4H 上下文" value={formatContextLabel(state.detail.context_4h)} />
              <KeyValue label="1H 上下文" value={formatContextLabel(state.detail.context_1h)} />
              <KeyValue label="15m 上下文" value={formatContextLabel(state.detail.context_15m)} />
              <KeyValue label="5m 上下文" value={formatContextLabel(state.detail.context_5m)} />
            </div>
          </Panel>

          <Panel title="建议参数" eyebrow="计划">
            <div className="grid gap-4 md:grid-cols-2">
              <KeyValue
                label="入场区间"
                value={formatRange(state.detail.entry_zone_low, state.detail.entry_zone_high)}
              />
              <KeyValue label="止损" value={state.detail.stop_loss} />
              <KeyValue label="止盈一" value={state.detail.take_profit_1} />
              <KeyValue label="止盈二" value={state.detail.take_profit_2} />
              <KeyValue label="预估 RR" value={state.detail.rr_estimate} />
              <KeyValue label="仓位建议" value={formatPositionHint(state.detail.position_hint)} />
            </div>
          </Panel>

          <Panel title="解释说明" eyebrow="决策">
            <div className="space-y-4">
              <ReasonBlock
                title="做单理由"
                body={state.detail.do_reason ?? '暂无'}
                tone="default"
              />
              <ReasonBlock
                title="不做单理由"
                body={formatNoTradeReason(state.detail.no_trade_reason)}
                tone={state.detail.no_trade_reason ? 'danger' : 'default'}
              />
              <div className="rounded-[20px] border border-[var(--line)] bg-[var(--panel-strong)] px-4 py-4">
                <p className="text-xs uppercase tracking-[0.26em] text-[var(--muted)]">
                  风险标记
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {riskFlags.length === 0 ? (
                    <span className="text-sm text-[var(--muted)]">暂无</span>
                  ) : (
                    riskFlags.map((flag) => (
                    <span
                        key={flag}
                        className="rounded-full border border-[var(--line)] px-3 py-1 text-xs uppercase tracking-[0.16em] text-[var(--muted)]"
                      >
                        {formatRiskFlag(flag)}
                      </span>
                    ))
                  )}
                </div>
              </div>
              {priorityExplanation ? (
                <div className="rounded-[20px] border border-[var(--line)] bg-[var(--panel-strong)] px-4 py-4">
                  <p className="text-xs uppercase tracking-[0.26em] text-[var(--muted)]">
                    当前优先级判断
                  </p>
                  <p className="mt-3 text-sm leading-6 text-white">
                    {priorityExplanation.summary}
                  </p>
                  <div className="mt-3 space-y-2">
                    {priorityExplanation.reasons.map((item) => (
                      <p key={item} className="text-sm leading-6 text-[var(--muted)]">
                        {item}
                      </p>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>
          </Panel>
        </section>

        <section className="space-y-4">
          <Panel title="评分拆解" eyebrow="评分">
            <div className="grid gap-4 sm:grid-cols-3">
              <ScoreStat label="规则评分" value={state.detail.rule_score} />
              <ScoreStat label="LLM 评分" value={state.detail.llm_score} />
              <ScoreStat label="最终评分" value={state.detail.final_score} accent />
            </div>

            <div className="mt-5 space-y-3">
              {state.detail.score_breakdown.length === 0 ? (
                <div className="rounded-[20px] border border-dashed border-[var(--line)] px-4 py-5 text-sm text-[var(--muted)]">
                  当前没有评分拆解项。
                </div>
              ) : (
                state.detail.score_breakdown.map((item) => {
                  // Convert score/max into a clamped width so incomplete rows still render safely.
                  const ratio = Math.max(
                    0,
                    Math.min(
                      100,
                      (Number(item.score_value) / Math.max(Number(item.max_value), 1)) * 100,
                    ),
                  );

                  return (
                    <div
                      key={`${item.score_item}-${item.score_source}`}
                      className="rounded-[20px] border border-[var(--line)] bg-[var(--panel-strong)] px-4 py-4"
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div>
                          <p className="text-sm font-medium text-white">
                            {formatScoreItem(item.score_item)}
                          </p>
                          <p className="mt-1 text-xs uppercase tracking-[0.18em] text-[var(--muted)]">
                            {formatScoreSource(item.score_source)}
                          </p>
                        </div>
                        <span className="text-sm font-semibold text-white">
                          {item.score_value} / {item.max_value}
                        </span>
                      </div>
                      <div className="mt-3 h-2 rounded-full bg-white/6">
                        <div
                          className="h-2 rounded-full bg-[var(--bull)]"
                          style={{ width: `${ratio}%` }}
                        />
                      </div>
                      {item.score_reason ? (
                        <p className="mt-3 text-sm text-[var(--muted)]">{item.score_reason}</p>
                      ) : null}
                    </div>
                  );
                })
              )}
            </div>
          </Panel>

          <Panel title="生命周期时间线" eyebrow="事件">
            <div className="space-y-3">
              {state.events.length === 0 ? (
                <div className="rounded-[20px] border border-dashed border-[var(--line)] px-4 py-5 text-sm text-[var(--muted)]">
                  当前还没有生命周期事件。
                </div>
              ) : (
                state.events.map((event) => (
                  <TimelineItem key={event.id} event={event} />
                ))
              )}
            </div>
          </Panel>
        </section>
      </div>
    </section>
  );
}

function Panel({
  eyebrow,
  title,
  children,
}: Readonly<{
  eyebrow: string;
  title: string;
  children: React.ReactNode;
}>): React.JSX.Element {
  return (
    <article className="rounded-[28px] border border-[var(--line)] bg-[var(--panel)] p-5">
      <p className="text-xs uppercase tracking-[0.3em] text-[var(--muted)]">{eyebrow}</p>
      <h3 className="mt-2 text-2xl font-semibold">{title}</h3>
      <div className="mt-5">{children}</div>
    </article>
  );
}

function KeyValue({
  label,
  value,
}: {
  label: string;
  value: string | null;
}): React.JSX.Element {
  return (
    <div className="rounded-[20px] border border-[var(--line)] bg-[var(--panel-strong)] px-4 py-4">
      <p className="text-xs uppercase tracking-[0.26em] text-[var(--muted)]">{label}</p>
      <p className="mt-3 text-base text-white">{value ?? '暂无'}</p>
    </div>
  );
}

function ScoreStat({
  label,
  value,
  accent = false,
}: {
  label: string;
  value: string | null;
  accent?: boolean;
}): React.JSX.Element {
  return (
    <div className="rounded-[20px] border border-[var(--line)] bg-[var(--panel-strong)] px-4 py-4">
      <p className="text-xs uppercase tracking-[0.26em] text-[var(--muted)]">{label}</p>
      <p className={`mt-3 text-2xl font-semibold ${accent ? 'text-[var(--bull)]' : 'text-white'}`}>
        {value ?? '暂无'}
      </p>
    </div>
  );
}

function ReasonBlock({
  title,
  body,
  tone,
}: {
  title: string;
  body: string;
  tone: 'default' | 'danger';
}): React.JSX.Element {
  return (
    <div
      className={`rounded-[20px] border px-4 py-4 ${
        tone === 'danger'
          ? 'border-rose-400/20 bg-rose-400/10'
          : 'border-[var(--line)] bg-[var(--panel-strong)]'
      }`}
    >
      <p className="text-xs uppercase tracking-[0.26em] text-[var(--muted)]">{title}</p>
      <p className="mt-3 text-sm leading-6 text-white">{body}</p>
    </div>
  );
}

function ExecutionList({
  title,
  items,
  emptyText,
  tone,
}: {
  title: string;
  items: string[];
  emptyText: string;
  tone: 'default' | 'danger';
}): React.JSX.Element {
  return (
    <div
      className={`rounded-[20px] border px-4 py-4 ${
        tone === 'danger'
          ? 'border-rose-400/20 bg-rose-400/10'
          : 'border-[var(--line)] bg-[var(--panel-strong)]'
      }`}
    >
      <p className="text-xs uppercase tracking-[0.26em] text-[var(--muted)]">{title}</p>
      {items.length === 0 ? (
        <p className="mt-3 text-sm text-[var(--muted)]">{emptyText}</p>
      ) : (
        <div className="mt-3 space-y-2">
          {items.map((item) => (
            <p key={item} className="text-sm leading-6 text-white">
              {item}
            </p>
          ))}
        </div>
      )}
    </div>
  );
}

function StatusPill({ label }: { label: string }): React.JSX.Element {
  return (
    <span className="rounded-full border border-[var(--line)] px-3 py-2 text-xs uppercase tracking-[0.18em] text-[var(--muted)]">
      {label}
    </span>
  );
}

function TimelineItem({ event }: { event: SignalEvent }): React.JSX.Element {
  // Collapse status transition fields into one readable sentence for the timeline card.
  const transitionLabel =
    event.from_status && event.to_status
      ? `${formatSignalStatus(event.from_status)} -> ${formatSignalStatus(event.to_status)}`
      : formatSignalStatus(event.to_status ?? event.from_status ?? event.event_type);

  return (
    <div className="rounded-[20px] border border-[var(--line)] bg-[var(--panel-strong)] px-4 py-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm font-medium text-white">{formatEventType(event.event_type)}</p>
          <p className="mt-1 text-xs uppercase tracking-[0.18em] text-[var(--muted)]">
            {transitionLabel}
          </p>
        </div>
        <span className="text-xs text-[var(--muted)]">{formatDateTime(event.event_time)}</span>
      </div>
      {event.event_payload ? (
        <div className="mt-3 space-y-2 rounded-2xl bg-black/20 px-3 py-3 text-xs text-[var(--muted)]">
          {formatEventPayloadEntries(event.event_payload).map((item) => (
            <div key={item.label} className="grid gap-1 md:grid-cols-[112px_1fr]">
              <span className="text-[var(--muted)]">{item.label}</span>
              <span className="break-all text-white">{item.value}</span>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function formatEventPayloadEntries(payload: unknown): Array<{ label: string; value: string }> {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return [
      {
        label: '事件内容',
        value: formatUnknownValue(payload),
      },
    ];
  }

  return Object.entries(payload as Record<string, unknown>).map(([key, value]) => ({
    label: formatEventPayloadKey(key),
    value: formatEventPayloadValue(key, value),
  }));
}

function formatEventPayloadValue(key: string, value: unknown): string {
  if (value === null || value === undefined) {
    return '暂无';
  }

  if (key === 'judge_label' && typeof value === 'string') {
    return formatJudgeLabel(value);
  }

  if (key === 'position_hint_adjustment' && typeof value === 'string') {
    return value === 'unchanged' ? '保持原仓位' : formatPositionHint(value);
  }

  if (key === 'run_status' && typeof value === 'string') {
    return formatLlmRunStatus(value);
  }

  if (key === 'trigger_status' && typeof value === 'string') {
    return formatContextLabel(value);
  }

  if (key === 'result_label' && typeof value === 'string') {
    return formatResultLabel(value);
  }

  if ((key === 'reason' || key === 'no_trade_reason') && typeof value === 'string') {
    return formatNoTradeReason(value);
  }

  if (Array.isArray(value)) {
    return value
      .map((item) =>
        typeof item === 'string' && key.includes('risk')
          ? formatRiskFlag(item)
          : formatUnknownValue(item),
      )
      .join('、');
  }

  return formatUnknownValue(value);
}

function formatUnknownValue(value: unknown): string {
  if (value === null || value === undefined) {
    return '暂无';
  }

  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return String(value);
  }

  return JSON.stringify(value);
}

function formatRange(low: string | null, high: string | null): string {
  if (!low && !high) {
    return '暂无';
  }

  return `${low ?? '暂无'} ~ ${high ?? '暂无'}`;
}

function formatDateTime(value: string): string {
  return new Intl.DateTimeFormat('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: 'Asia/Shanghai',
  }).format(new Date(value));
}

function buildPriorityExplanation(
  detail: SignalDetail,
  executionPlan: TradeExecutionPlan | null,
  riskFlags: string[],
): { summary: string; reasons: string[] } {
  const finalScore = Number(detail.final_score ?? 0);
  const reasons: string[] = [];

  if (Number.isFinite(finalScore) && finalScore < 80) {
    reasons.push(`当前最终评分为 ${detail.final_score ?? '暂无'}，尚未进入高优先级关注区间。`);
  } else {
    reasons.push(`当前最终评分为 ${detail.final_score ?? '暂无'}，已具备较高优先级。`);
  }

  if (detail.no_trade_reason) {
    reasons.push(`系统仍保留不做单提示：${formatNoTradeReason(detail.no_trade_reason)}`);
  }

  if (executionPlan?.blockers.length) {
    reasons.push(`程序侧存在 ${executionPlan.blockers.length} 条阻断项，需要先解除后再继续关注。`);
  } else if (executionPlan?.warnings.length) {
    reasons.push(`程序侧没有硬性阻断，但还有 ${executionPlan.warnings.length} 条风险提醒。`);
  }

  if (riskFlags.length > 0) {
    reasons.push(`当前风险标记包括：${riskFlags.map((item) => formatRiskFlag(item)).join('、')}。`);
  }

  if (detail.signal_status === 'watching') {
    reasons.push('当前信号处于观察阶段，说明条件接近成立，但还没有进入最终触发。');
  }

  if (detail.signal_status === 'invalidated' || detail.signal_status === 'expired') {
    reasons.push('当前信号已经退出有效生命周期，不会再进入高优先级列表。');
  }

  return {
    summary:
      detail.signal_status === 'watching' && finalScore >= 80
        ? '这是一个值得持续观察的高优先级候选，但是否继续关注仍取决于程序侧风控与触发条件。'
        : '当前信号仍可参考，但系统会根据评分、状态和程序侧风控决定是否把它列为优先关注对象。',
    reasons,
  };
}
