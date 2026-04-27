import { Inject, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Queue } from 'bullmq';
import { Repository } from 'typeorm';

import { AnalysisSummaryDto } from '../analysis/dto/analysis-summary.dto';
import { LlmService } from '../llm/llm.service';
import { ALERT_DISPATCH_QUEUE, AlertDispatchJobPayload } from '../queue/queue.constants';
import { RealtimePublisherService } from '../realtime/realtime-publisher.service';
import {
  evaluateExecutionRiskPolicy,
  resolveRiskAdjustedPositionHint,
} from '../risk/risk-policy';
import { SettingService } from '../setting/setting.service';
import { SignalCandidateEntity } from '../signal/signal-candidate.entity';
import { SignalEventEntity } from '../signal/signal-event.entity';
import { AlertEntity } from './alert.entity';
import { TelegramClient } from './telegram.client';

@Injectable()
export class AlertService {
  private readonly retryScheduleMs = [5_000, 15_000, 30_000];
  private readonly inFlightSignalPushes = new Set<string>();

  constructor(
    @InjectRepository(AlertEntity)
    private readonly alertRepository: Repository<AlertEntity>,
    @InjectRepository(SignalCandidateEntity)
    private readonly signalRepository: Repository<SignalCandidateEntity>,
    @InjectRepository(SignalEventEntity)
    private readonly signalEventRepository: Repository<SignalEventEntity>,
    @Inject(ALERT_DISPATCH_QUEUE)
    private readonly alertDispatchQueue: Queue<AlertDispatchJobPayload>,
    private readonly telegramClient: TelegramClient,
    private readonly llmService: LlmService,
    private readonly realtimePublisher: RealtimePublisherService,
    private readonly settingService: SettingService,
  ) {}

  async enqueuePendingSignalPushes(limit = 20): Promise<{
    checked: number;
    queued: number;
  }> {
    if (!(await this.settingService.isTelegramEnabled()) || !this.telegramClient.isReady()) {
      return {
        checked: 0,
        queued: 0,
      };
    }

    const rows = await this.signalRepository.query(
      `
        SELECT signal.signal_uuid
        FROM signal_candidates signal
        WHERE (
            (signal.signal_status = 'scored' AND COALESCE(signal.rule_score, 0) >= 65)
            OR (signal.signal_status = 'judged' AND signal.push_decision = true)
          )
          AND NOT EXISTS (
            SELECT 1
            FROM alerts alert
            WHERE alert.signal_uuid = signal.signal_uuid
              AND alert.channel = 'telegram'
              AND alert.alert_type = 'signal_card'
          )
          AND (signal.expires_at IS NULL OR signal.expires_at > NOW())
        ORDER BY signal.created_at DESC
        LIMIT $1
      `,
      [limit],
    );

    let checked = 0;
    let queued = 0;

    for (const row of rows) {
      const signalUuid = row?.signal_uuid;
      if (typeof signalUuid !== 'string' || signalUuid.length === 0) {
        continue;
      }

      checked += 1;
      if (await this.enqueueSignalPush(signalUuid)) {
        queued += 1;
      }
    }

    return {
      checked,
      queued,
    };
  }

  async enqueueSignalPush(signalUuid: string): Promise<boolean> {
    if (!(await this.settingService.isTelegramEnabled())) {
      return false;
    }

    const signal = await this.signalRepository.findOne({
      where: { signal_uuid: signalUuid },
    });

    if (!signal) {
      return false;
    }

    const preparedSignal = await this.ensureSignalJudged(signal);

    if (!(await this.shouldPushSignal(preparedSignal)) || !this.telegramClient.isReady()) {
      return false;
    }

    const dedupeKey = this.buildSignalPushDedupeKey(preparedSignal);
    if (this.inFlightSignalPushes.has(dedupeKey)) {
      return false;
    }
    this.inFlightSignalPushes.add(dedupeKey);

    try {
      const hasDuplicate = await this.hasRecentDuplicate(preparedSignal);

      if (hasDuplicate) {
        return false;
      }
      const signalCard = await this.llmService.generateSignalCard({
        signal_uuid: preparedSignal.signal_uuid,
        symbol: preparedSignal.symbol,
        setup_type: preparedSignal.setup_type,
        direction: preparedSignal.direction,
        final_score: Number(preparedSignal.final_score ?? 0),
        position_hint: preparedSignal.position_hint,
        entry_zone: [preparedSignal.entry_zone_low, preparedSignal.entry_zone_high],
        stop_loss: preparedSignal.stop_loss,
        tp1: preparedSignal.take_profit_1,
        tp2: preparedSignal.take_profit_2,
        do_reason: preparedSignal.do_reason,
        no_trade_reason: preparedSignal.no_trade_reason,
        risk_flags: this.readRiskFlags(preparedSignal.risk_flags),
        environment_label: preparedSignal.environment_label,
      });

      const alert = this.alertRepository.create({
        signal_uuid: preparedSignal.signal_uuid,
        channel: 'telegram',
        alert_type: 'signal_card',
        content_text: signalCard.telegram_short_message,
        delivery_status: 'pending',
        retry_count: 0,
        max_retries: 3,
        next_retry_at: null,
        delivered_at: null,
        error_message: null,
      });
      const savedAlert = await this.alertRepository.save(alert);

      await this.alertDispatchQueue.add(
        'alert.dispatch',
        {
          alertId: String(savedAlert.id),
        },
        undefined,
      );
      return true;
    } finally {
      this.inFlightSignalPushes.delete(dedupeKey);
    }
  }

  private async ensureSignalJudged(
    signal: SignalCandidateEntity,
  ): Promise<SignalCandidateEntity> {
    const ruleScore = Number(signal.rule_score ?? 0);

    if (signal.signal_status !== 'scored' || ruleScore < 65) {
      return signal;
    }

    const judgement = await this.llmService.generateSignalJudge({
      signal_uuid: signal.signal_uuid,
      symbol: signal.symbol,
      setup_type: signal.setup_type,
      direction: signal.direction,
      rule_score: ruleScore,
      score_breakdown: signal.score_breakdown ?? {},
      context_4h: signal.context_4h ?? 'unknown',
      context_1h: signal.context_1h ?? 'unknown',
      context_15m: signal.context_15m ?? 'unknown',
      context_5m: signal.context_5m ?? 'unknown',
      risk_flags: this.readRiskFlags(signal.risk_flags),
      entry_zone: [signal.entry_zone_low, signal.entry_zone_high],
      stop_loss: signal.stop_loss,
      tp1: signal.take_profit_1,
      tp2: signal.take_profit_2,
      rr_estimate: Number(signal.rr_estimate ?? 0),
    });
    // Reject 分支会追加更面向用户的“不做单解释”，避免详情页只看到一句过短的风险备注。
    const noTradeExplanation =
      judgement.judge_label === 'reject'
        ? await this.llmService.generateNoTradeExplain({
            signal_uuid: signal.signal_uuid,
            symbol: signal.symbol,
            setup_type: signal.setup_type,
            direction: signal.direction,
            environment_label: signal.environment_label,
            alignment_status: signal.alignment_status,
            risk_level: null,
            rule_score: ruleScore,
            llm_score: judgement.llm_score,
            final_score: this.calculateFinalScore(ruleScore, judgement.llm_score),
            key_risk_comment: judgement.key_risk_comment,
            context_4h: signal.context_4h ?? 'unknown',
            context_1h: signal.context_1h ?? 'unknown',
            context_15m: signal.context_15m ?? 'unknown',
            context_5m: signal.context_5m ?? 'unknown',
            risk_flags: this.readRiskFlags(signal.risk_flags),
            entry_zone: [signal.entry_zone_low, signal.entry_zone_high],
            stop_loss: signal.stop_loss,
            tp1: signal.take_profit_1,
            tp2: signal.take_profit_2,
          })
        : null;
    const previousStatus = signal.signal_status;
    const llmAdjustedPosition = this.applyPositionHintAdjustment(
      signal.position_hint,
      judgement.position_hint_adjustment,
    );
    const finalScore = this.calculateFinalScore(ruleScore, judgement.llm_score);
    const riskFlags = this.readRiskFlags(signal.risk_flags);
    const programRiskDecision = await this.evaluateProgramRisk(signal, riskFlags);
    const nextPosition = resolveRiskAdjustedPositionHint(
      llmAdjustedPosition,
      riskFlags,
      signal.rr_estimate,
      this.formatScore(finalScore),
    );

    signal.llm_score = this.formatScore(judgement.llm_score);
    signal.final_score = this.formatScore(finalScore);
    signal.position_hint = nextPosition;
    signal.signal_status = 'judged';
    signal.push_decision =
      judgement.judge_label !== 'reject' &&
      finalScore >= 65 &&
      programRiskDecision.blockers.length === 0;
    signal.do_reason =
      judgement.judge_label === 'reject' ? null : judgement.final_reasoning;
    signal.no_trade_reason =
      judgement.judge_label === 'reject'
        ? noTradeExplanation?.no_trade_reason ?? judgement.key_risk_comment
        : null;
    await this.signalRepository.save({ ...signal });

    await this.signalEventRepository.save(
      this.signalEventRepository.create({
        signal_uuid: signal.signal_uuid,
        event_type: 'signal_judged',
        from_status: previousStatus,
        to_status: 'judged',
        event_time: new Date(),
        event_payload: {
          judge_label: judgement.judge_label,
          llm_score: judgement.llm_score,
          final_score: finalScore,
          position_hint_adjustment: judgement.position_hint_adjustment,
          key_risk_comment: judgement.key_risk_comment,
          run_status: judgement.run_status,
        },
      }),
    );
    await this.realtimePublisher.publishSignalStatusChanged({
      signal_uuid: signal.signal_uuid,
      from_status: previousStatus,
      to_status: 'judged',
      timestamp: new Date().toISOString(),
    });

    if (judgement.judge_label === 'reject') {
      signal.signal_status = 'invalidated';
      signal.push_decision = false;
      await this.signalRepository.save({ ...signal });

      await this.signalEventRepository.save(
        this.signalEventRepository.create({
          signal_uuid: signal.signal_uuid,
          event_type: 'signal_invalidated',
          from_status: 'judged',
          to_status: 'invalidated',
          event_time: new Date(),
          event_payload: {
            reason: noTradeExplanation?.no_trade_reason ?? judgement.key_risk_comment,
            judge_label: judgement.judge_label,
            key_risk_comment: judgement.key_risk_comment,
            next_observation: noTradeExplanation?.next_observation ?? null,
            run_status: noTradeExplanation?.run_status ?? judgement.run_status,
          },
        }),
      );
      await this.realtimePublisher.publishSignalStatusChanged({
        signal_uuid: signal.signal_uuid,
        from_status: 'judged',
        to_status: 'invalidated',
        timestamp: new Date().toISOString(),
      });

      return signal;
    }

    if (programRiskDecision.blockers.length > 0) {
      signal.signal_status = 'invalidated';
      signal.push_decision = false;
      signal.do_reason = null;
      signal.no_trade_reason = programRiskDecision.blockers[0];
      await this.signalRepository.save({ ...signal });

      await this.signalEventRepository.save(
        this.signalEventRepository.create({
          signal_uuid: signal.signal_uuid,
          event_type: 'signal_invalidated',
          from_status: 'judged',
          to_status: 'invalidated',
          event_time: new Date(),
          event_payload: {
            reason: programRiskDecision.blockers[0],
            judge_label: judgement.judge_label,
            key_risk_comment: judgement.key_risk_comment,
            next_observation: null,
            run_status: 'program_risk_guard',
          },
        }),
      );
      await this.realtimePublisher.publishSignalStatusChanged({
        signal_uuid: signal.signal_uuid,
        from_status: 'judged',
        to_status: 'invalidated',
        timestamp: new Date().toISOString(),
      });
    }

    return signal;
  }

  async processDispatchJob(payload: AlertDispatchJobPayload): Promise<void> {
    if (!(await this.settingService.isTelegramEnabled())) {
      return;
    }

    const alert = await this.alertRepository.findOne({
      where: { id: payload.alertId },
    });

    if (!alert || !alert.signal_uuid) {
      return;
    }

    const signal = await this.signalRepository.findOne({
      where: { signal_uuid: alert.signal_uuid },
    });

    if (!signal) {
      return;
    }

    try {
      await this.telegramClient.sendSignalAlert(alert.content_text ?? '');
      await this.markDispatchSuccess(alert, signal);
    } catch (error) {
      await this.markDispatchFailure(alert, error);
    }
  }

  private async shouldPushSignal(signal: SignalCandidateEntity): Promise<boolean> {
    const finalScore = Number(signal.final_score ?? 0);
    const rrEstimate = Number(signal.rr_estimate ?? 0);
    const reason = signal.do_reason?.trim() ?? '';
    const [pushThreshold, minRr] = await Promise.all([
      this.settingService.getPushThreshold(),
      this.settingService.getMinRr(),
    ]);
    const activeTimeframes = await this.settingService.getActiveTimeframes();
    const riskDecision = evaluateExecutionRiskPolicy(
      {
        signal_status: signal.signal_status,
        direction: signal.direction,
        setup_type: signal.setup_type,
        alignment_status: signal.alignment_status,
        context_4h: signal.context_4h,
        context_1h: signal.context_1h,
        environment_label: signal.environment_label,
        rr_estimate: signal.rr_estimate,
        stop_loss: signal.stop_loss,
        position_hint: signal.position_hint,
        risk_flags: this.readRiskFlags(signal.risk_flags),
        expires_at: signal.expires_at,
        available_timeframes: activeTimeframes,
      },
      minRr,
      {
        requireTriggered: false,
      },
    );

    return (
      ['scored', 'judged'].includes(signal.signal_status) &&
      signal.push_decision &&
      finalScore >= pushThreshold &&
      rrEstimate >= minRr &&
      reason !== '' &&
      riskDecision.blockers.length === 0
    );
  }

  private async evaluateProgramRisk(
    signal: SignalCandidateEntity,
    riskFlags: string[],
  ): Promise<ReturnType<typeof evaluateExecutionRiskPolicy>> {
    const [minRr, activeTimeframes] = await Promise.all([
      this.settingService.getMinRr(),
      this.settingService.getActiveTimeframes(),
    ]);

    return evaluateExecutionRiskPolicy(
      {
        signal_status: signal.signal_status,
        direction: signal.direction,
        setup_type: signal.setup_type,
        alignment_status: signal.alignment_status,
        context_4h: signal.context_4h,
        context_1h: signal.context_1h,
        environment_label: signal.environment_label,
        rr_estimate: signal.rr_estimate,
        stop_loss: signal.stop_loss,
        position_hint: signal.position_hint,
        risk_flags: riskFlags,
        expires_at: signal.expires_at,
        available_timeframes: activeTimeframes,
      },
      minRr,
      {
        requireTriggered: false,
      },
    );
  }

  private async hasRecentDuplicate(signal: SignalCandidateEntity): Promise<boolean> {
    const rows = await this.alertRepository.query(
      `
        SELECT alert.id
        FROM alerts alert
        INNER JOIN signal_candidates signal
          ON signal.signal_uuid = alert.signal_uuid
        WHERE alert.channel = $1
          AND alert.alert_type = $2
          AND alert.delivery_status IN ($3, $4, $5)
          AND signal.symbol = $6
          AND signal.setup_type = $7
          AND signal.direction = $8
          AND signal.entry_zone_low IS NOT DISTINCT FROM $9::numeric
          AND signal.entry_zone_high IS NOT DISTINCT FROM $10::numeric
          AND signal.stop_loss IS NOT DISTINCT FROM $11::numeric
          AND signal.take_profit_1 IS NOT DISTINCT FROM $12::numeric
          AND signal.take_profit_2 IS NOT DISTINCT FROM $13::numeric
          AND alert.created_at >= NOW() - INTERVAL '2 hours'
        LIMIT 1
      `,
      [
        'telegram',
        'signal_card',
        'pending',
        'retrying',
        'sent',
        signal.symbol,
        signal.setup_type,
        signal.direction,
        signal.entry_zone_low,
        signal.entry_zone_high,
        signal.stop_loss,
        signal.take_profit_1,
        signal.take_profit_2,
      ],
    );

    return rows.length > 0;
  }

  private buildSignalPushDedupeKey(signal: SignalCandidateEntity): string {
    const priceLevels = [
      signal.entry_zone_low,
      signal.entry_zone_high,
      signal.stop_loss,
      signal.take_profit_1,
      signal.take_profit_2,
    ];
    const hasAnyPriceLevel = priceLevels.some(
      (value) => typeof value === 'string' && value.trim().length > 0,
    );

    if (!hasAnyPriceLevel) {
      return `signal:${signal.signal_uuid}`;
    }

    return [
      'setup',
      signal.symbol,
      signal.setup_type,
      signal.direction,
      ...priceLevels.map((value) => value ?? ''),
    ].join('|');
  }

  private async markDispatchSuccess(
    alert: AlertEntity,
    signal: SignalCandidateEntity,
  ): Promise<void> {
    alert.delivery_status = 'sent';
    alert.delivered_at = new Date();
    alert.next_retry_at = null;
    alert.error_message = null;
    await this.alertRepository.save(alert);

    const fromStatus = signal.signal_status;
    signal.signal_status = 'pushed';
    await this.signalRepository.save(signal);
    await this.signalEventRepository.save(
      this.signalEventRepository.create({
        signal_uuid: signal.signal_uuid,
        event_type: 'signal_pushed',
        from_status: fromStatus,
        to_status: 'pushed',
        event_time: new Date(),
        event_payload: {
          channel: 'telegram',
        },
      }),
    );
    await this.realtimePublisher.publishSignalStatusChanged({
      signal_uuid: signal.signal_uuid,
      from_status: fromStatus,
      to_status: 'pushed',
      timestamp: new Date().toISOString(),
    });

    // 推送成功后立刻转入观察期，避免页面看到一个长期停留的 pushed 中间态。
    signal.signal_status = 'watching';
    await this.signalRepository.save(signal);
    await this.signalEventRepository.save(
      this.signalEventRepository.create({
        signal_uuid: signal.signal_uuid,
        event_type: 'signal_watching',
        from_status: 'pushed',
        to_status: 'watching',
        event_time: new Date(),
        event_payload: {
          trigger_status: signal.trigger_status,
        },
      }),
    );
    await this.realtimePublisher.publishSignalStatusChanged({
      signal_uuid: signal.signal_uuid,
      from_status: 'pushed',
      to_status: 'watching',
      timestamp: new Date().toISOString(),
    });
  }

  private async markDispatchFailure(alert: AlertEntity, error: unknown): Promise<void> {
    const baseDelayMs = this.retryScheduleMs[alert.retry_count] ?? 0;
    const retryAfterMs = this.extractRetryAfterMs(error);

    if (alert.retry_count >= alert.max_retries) {
      alert.delivery_status = 'failed';
      alert.error_message = this.extractErrorMessage(error);
      alert.next_retry_at = null;
      await this.alertRepository.save(alert);
      return;
    }

    const delayMs = Math.max(baseDelayMs, retryAfterMs ?? 0);
    const nextRetryAt = new Date(Date.now() + delayMs);

    // retry_count 记录的是“已经安排过多少次重试”，方便和 5/15/30s 节奏一一对应。
    alert.retry_count += 1;
    alert.delivery_status = 'retrying';
    alert.next_retry_at = nextRetryAt;
    alert.error_message = this.extractErrorMessage(error);
    await this.alertRepository.save(alert);

    await this.alertDispatchQueue.add(
      'alert.dispatch',
      {
        alertId: String(alert.id),
      },
      {
        delay: delayMs,
      },
    );
  }

  private extractRetryAfterMs(error: unknown): number | null {
    const retryAfter =
      this.readNumber(error, ['parameters', 'retry_after']) ??
      this.readNumber(error, ['response', 'parameters', 'retry_after']) ??
      this.readNumber(error, ['error', 'parameters', 'retry_after']);

    return retryAfter !== null ? retryAfter * 1_000 : null;
  }

  private extractErrorMessage(error: unknown): string {
    if (error instanceof Error) {
      return error.message;
    }

    return 'telegram delivery failed';
  }

  private readNumber(input: unknown, path: string[]): number | null {
    let cursor: unknown = input;

    for (const segment of path) {
      if (typeof cursor !== 'object' || cursor === null || !(segment in cursor)) {
        return null;
      }

      cursor = (cursor as Record<string, unknown>)[segment];
    }

    return typeof cursor === 'number' ? cursor : null;
  }

  private readRiskFlags(input: unknown): string[] {
    return Array.isArray(input)
      ? input.filter((item): item is string => typeof item === 'string')
      : [];
  }

  private applyPositionHintAdjustment(
    current: string | null,
    adjustment: 'light' | 'medium' | 'heavy' | 'unchanged',
  ): string {
    if (adjustment !== 'unchanged') {
      return adjustment;
    }

    return current ?? 'light';
  }

  private calculateFinalScore(ruleScore: number, llmScore: number): number {
    return Number((ruleScore * 0.6 + llmScore * 0.4).toFixed(4));
  }

  private formatScore(value: number): string {
    return value.toFixed(4);
  }

  buildScheduledSummaryMessage(
    input: Array<{
      symbol: string;
      summary: AnalysisSummaryDto;
      price: string | null;
      time: string | null;
    }>,
  ): string {
    const nowShanghai = new Date().toLocaleString('zh-CN', {
      hour12: false,
      timeZone: 'Asia/Shanghai',
    });
    const formatTime = (value: string | null): string =>
      value
        ? new Date(value).toLocaleString('zh-CN', { hour12: false, timeZone: 'Asia/Shanghai' })
        : '未知时间';
    const formatPrice = (value: string | null): string => value ?? '未知价格';
    const normalize = (text: string): string => {
      const output = text
        .replace(/\s+/g, ' ')
        .replace(/trade_permission\s*:\s*false/gi, '交易权限：关闭')
        .replace(/trade_permission\s*:\s*true/gi, '交易权限：开启')
        .replace(/alignment_status\s*=\s*strongly_conflicted/gi, '周期一致性：强冲突')
        .replace(/alignment_status\s*=\s*partially_conflicted/gi, '周期一致性：部分冲突')
        .replace(/alignment_status\s*=\s*aligned/gi, '周期一致性：一致')
        .replace(/risk_level\s*=\s*low/gi, '风险等级：低')
        .replace(/risk_level\s*=\s*medium/gi, '风险等级：中')
        .replace(/risk_level\s*=\s*high/gi, '风险等级：高')
        .replace(/strongly_conflicted/gi, '强冲突')
        .replace(/partially_conflicted/gi, '部分冲突')
        .replace(/trigger_pending/gi, '触发待确认')
        .replace(/conflict_zone/gi, '冲突区域')
        .replace(/no_trigger/gi, '未触发')
        .trim();

      if (output.endsWith('。') || output.endsWith('!') || output.endsWith('！')) {
        return output;
      }

      return `${output}。`;
    };
    const compactSummaryLong = (text: string): string => {
      const normalized = normalize(text);
      const segments = normalized
        .split(/[。！？]/)
        .map((item) => item.trim())
        .filter((item) => item.length > 0);

      // 摘要保留前 2 句，避免 Telegram 一屏过长影响阅读。
      return segments.slice(0, 2).join('；') + (segments.length > 0 ? '。' : '');
    };
    const uniqueLines = (lines: string[]): string[] => {
      const seen = new Set<string>();
      return lines.filter((line) => {
        const key = line.trim();
        if (!key || seen.has(key)) {
          return false;
        }
        seen.add(key);
        return true;
      });
    };

    const blocks = input.map((item) => {
      const lines = uniqueLines([
        `【${item.symbol}】`,
        `时间：${formatTime(item.time)} | 最新价：${formatPrice(item.price)}`,
        '',
        '市场结论',
        `- ${normalize(item.summary.summary_short)}`,
        `- ${compactSummaryLong(item.summary.summary_long)}`,
        '',
        '操作建议',
        `- ${normalize(item.summary.strategy_hint)}`,
        `- ${normalize(item.summary.tradable_summary)}`,
        '',
        '风险提示',
        `- ${normalize(item.summary.risk_note)}`,
      ]);

      return lines.join('\n');
    });

    return [
      '#定时摘要',
      `生成时间（上海）：${nowShanghai}`,
      '————————',
      ...blocks,
    ].join('\n\n');
  }

  async sendManualMessage(message: string): Promise<void> {
    if (!(await this.settingService.isTelegramEnabled())) {
      return;
    }

    await this.telegramClient.sendMessage(message);
  }
}
