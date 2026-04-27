import { ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Queue } from 'bullmq';
import { In, Repository } from 'typeorm';

import { KnowledgeService } from '../knowledge/knowledge.service';
import { LlmService } from '../llm/llm.service';
import {
  TRADE_REVIEW_QUEUE,
  TradeReviewJobPayload,
  TRADE_REVIEW_JOB_PREFIX,
} from '../queue/queue.constants';
import { SignalCandidateEntity } from '../signal/signal-candidate.entity';
import { TradeExecutionEntity } from '../trade/trade-execution.entity';
import { PeriodReviewDto } from './dto/period-review.dto';
import { PeriodReviewQueryDto } from './dto/period-review-query.dto';
import { TradeReviewDto } from './dto/trade-review.dto';
import { PeriodReviewEntity } from './period-review.entity';
import { TriggerTradeReviewDto } from './dto/trigger-trade-review.dto';
import { TradeReviewEntity } from './trade-review.entity';

@Injectable()
export class ReviewService {
  constructor(
    @InjectRepository(TradeReviewEntity)
    private readonly tradeReviewRepository: Repository<TradeReviewEntity>,
    @InjectRepository(PeriodReviewEntity)
    private readonly periodReviewRepository: Repository<PeriodReviewEntity>,
    @InjectRepository(TradeExecutionEntity)
    private readonly tradeRepository: Repository<TradeExecutionEntity>,
    @InjectRepository(SignalCandidateEntity)
    private readonly signalRepository: Repository<SignalCandidateEntity>,
    @Inject(TRADE_REVIEW_QUEUE)
    private readonly tradeReviewQueue: Queue<TradeReviewJobPayload>,
    private readonly llmService: LlmService,
    private readonly knowledgeService: KnowledgeService,
  ) {}

  async enqueueTradeReview(
    payload: TriggerTradeReviewDto,
  ): Promise<{
    job_id: string;
    status: string;
  }> {
    const trade = await this.tradeRepository.findOne({
      where: { trade_uuid: payload.trade_uuid },
    });

    if (!trade) {
      throw new NotFoundException('trade not found');
    }

    if (!trade.result_label) {
      throw new ConflictException('trade review requires a closed trade');
    }

    const job = await this.tradeReviewQueue.add('review.trade', {
      tradeUuid: payload.trade_uuid,
    });

    return {
      job_id: `${TRADE_REVIEW_JOB_PREFIX}:${String(job.id)}`,
      status: 'queued',
    };
  }

  async getTradeReview(tradeUuid: string): Promise<TradeReviewDto> {
    const review = await this.tradeReviewRepository.findOne({
      where: { trade_uuid: tradeUuid },
      order: {
        created_at: 'DESC',
      },
    });

    if (!review) {
      throw new NotFoundException('trade review not found');
    }

    return this.toTradeReviewDto(review);
  }

  async getPeriodReview(query: PeriodReviewQueryDto): Promise<PeriodReviewDto> {
    const periodStart = new Date(query.start);
    const periodEnd = new Date(query.end);

    const existingReview = await this.periodReviewRepository.findOne({
      where: {
        review_type: query.type,
        period_start: periodStart,
      },
      order: {
        created_at: 'DESC',
      },
    });

    if (existingReview && existingReview.period_end.getTime() === periodEnd.getTime()) {
      return this.toPeriodReviewDto(existingReview);
    }

    const closedTrades = await this.tradeRepository.find({
      where: {
        result_label: In(['tp_hit', 'sl_hit', 'manual_exit', 'breakeven']),
      },
      order: {
        exited_at: 'ASC',
      },
    });
    const periodTrades = closedTrades.filter(
      (item) =>
        item.exited_at &&
        item.exited_at.getTime() >= periodStart.getTime() &&
        item.exited_at.getTime() <= periodEnd.getTime(),
    );
    const signalUuids = periodTrades
      .map((item) => item.signal_uuid)
      .filter((value): value is string => typeof value === 'string' && value.length > 0);
    const relatedSignals =
      signalUuids.length > 0
        ? await this.signalRepository.find({
            where: {
              signal_uuid: In(signalUuids),
            },
          })
        : [];
    const setupBySignalUuid = new Map(
      relatedSignals.map((item) => [item.signal_uuid, item.setup_type ?? 'unknown_setup']),
    );
    const summaryPayload = this.buildPeriodReviewSummary(query.type, periodTrades, setupBySignalUuid);

    const review = await this.periodReviewRepository.save(
      this.periodReviewRepository.create({
        review_type: query.type,
        period_start: periodStart,
        period_end: periodEnd,
        total_trades: summaryPayload.total_trades,
        win_rate: summaryPayload.win_rate,
        avg_rr: summaryPayload.avg_rr,
        best_setup_type: summaryPayload.best_setup_type,
        worst_setup_type: summaryPayload.worst_setup_type,
        summary: summaryPayload.summary,
        high_risk_patterns: summaryPayload.high_risk_patterns,
        execution_biases: summaryPayload.execution_biases,
        review_status: 'completed',
      }),
    );

    // 周/月复盘生成后异步提炼知识，不阻塞用户读取周期结果。
    await this.knowledgeService.enqueuePeriodKnowledgeDistill(String(review.id));

    return this.toPeriodReviewDto(review);
  }

  async getReviewCenterOverview(): Promise<{
    trades: {
      list: TradeExecutionEntity[];
      pagination: { page: number; page_size: number; total: number };
    };
    period_reviews: {
      weekly: PeriodReviewDto;
      monthly: PeriodReviewDto;
    };
    knowledge: Awaited<ReturnType<KnowledgeService['list']>>;
  }> {
    const weeklyRange = this.buildCurrentWeekRange();
    const monthlyRange = this.buildCurrentMonthRange();
    const [trades, weekly, monthly, knowledge] = await Promise.all([
      this.tradeRepository.find({
        order: {
          created_at: 'DESC',
        },
        take: 10,
      }),
      this.getPeriodReview({
        type: 'weekly',
        start: weeklyRange.start.toISOString(),
        end: weeklyRange.end.toISOString(),
      }),
      this.getPeriodReview({
        type: 'monthly',
        start: monthlyRange.start.toISOString(),
        end: monthlyRange.end.toISOString(),
      }),
      this.knowledgeService.list({
        page: 1,
        page_size: 10,
      }),
    ]);

    return {
      trades: {
        list: trades,
        pagination: {
          page: 1,
          page_size: 10,
          total: trades.length,
        },
      },
      period_reviews: {
        weekly,
        monthly,
      },
      knowledge,
    };
  }

  async processTradeReviewJob(tradeUuid: string): Promise<TradeReviewDto> {
    const trade = await this.tradeRepository.findOne({
      where: { trade_uuid: tradeUuid },
    });

    if (!trade) {
      throw new NotFoundException('trade not found');
    }

    if (!trade.result_label) {
      throw new ConflictException('trade review requires a closed trade');
    }

    const signal = trade.signal_uuid
      ? await this.signalRepository.findOne({
          where: { signal_uuid: trade.signal_uuid },
        })
      : null;

    const reviewResult = await this.llmService.generateTradeReview({
      trade_uuid: trade.trade_uuid,
      symbol: trade.symbol,
      setup_type: signal?.setup_type ?? 'unknown_setup',
      direction: trade.direction,
      signal_context: {
        environment_label: signal?.environment_label ?? null,
        context_4h: signal?.context_4h ?? null,
        context_1h: signal?.context_1h ?? null,
        context_15m: signal?.context_15m ?? null,
        context_5m: signal?.context_5m ?? null,
        alignment_status: signal?.alignment_status ?? null,
      },
      entry_price: trade.entry_price,
      exit_price: trade.exit_price,
      stop_loss: trade.stop_loss,
      tp1: trade.take_profit,
      pnl_percent: trade.pnl_percent,
      rr_realized: trade.rr_realized,
      followed_plan: trade.followed_plan,
      execution_notes: trade.execution_notes,
      result_label: trade.result_label,
    });

    const review = await this.tradeReviewRepository.save(
      this.tradeReviewRepository.create({
        trade_uuid: trade.trade_uuid,
        review_time: new Date(),
        execution_quality: reviewResult.execution_quality,
        outcome_quality: reviewResult.outcome_quality,
        model_effectiveness: reviewResult.model_effectiveness,
        ai_summary: reviewResult.review_summary,
        key_lesson: reviewResult.key_lesson,
        improvement_suggestions: reviewResult.next_time_suggestion,
        tags: reviewResult.tags,
        // 降级结果保留可读复盘内容，但状态标成 pending_retry，便于后续补跑强模型版本。
        review_status:
          reviewResult.run_status === 'degraded' ? 'pending_retry' : 'completed',
      }),
    );

    return this.toTradeReviewDto(review);
  }

  private toTradeReviewDto(review: TradeReviewEntity): TradeReviewDto {
    return {
      trade_uuid: review.trade_uuid,
      review_time: review.review_time.toISOString(),
      execution_quality: review.execution_quality,
      outcome_quality: review.outcome_quality,
      model_effectiveness: review.model_effectiveness,
      review_summary: review.ai_summary,
      key_lesson: review.key_lesson,
      next_time_suggestion: review.improvement_suggestions,
      tags: Array.isArray(review.tags)
        ? review.tags.filter((item): item is string => typeof item === 'string')
        : [],
      review_status: review.review_status,
      created_at: review.created_at.toISOString(),
    };
  }

  private toPeriodReviewDto(review: PeriodReviewEntity): PeriodReviewDto {
    const summary =
      typeof review.summary === 'object' && review.summary !== null
        ? (review.summary as Record<string, unknown>)
        : {};

    return {
      review_type: review.review_type as 'weekly' | 'monthly',
      period_start: review.period_start.toISOString(),
      period_end: review.period_end.toISOString(),
      total_trades: review.total_trades ?? 0,
      win_rate: review.win_rate,
      avg_rr: review.avg_rr,
      best_setup_type: review.best_setup_type,
      worst_setup_type: review.worst_setup_type,
      summary: {
        overview:
          typeof summary.overview === 'string' ? summary.overview : '当前周期暂无复盘摘要。',
        strongest_edge:
          typeof summary.strongest_edge === 'string'
            ? summary.strongest_edge
            : '暂无明确优势模型。',
        weakest_edge:
          typeof summary.weakest_edge === 'string'
            ? summary.weakest_edge
            : '暂无明显弱势模型。',
      },
      high_risk_patterns: this.toStringArray(review.high_risk_patterns),
      execution_biases: this.toStringArray(review.execution_biases),
      review_status: review.review_status,
      created_at: review.created_at.toISOString(),
    };
  }

  private buildPeriodReviewSummary(
    reviewType: 'weekly' | 'monthly',
    trades: TradeExecutionEntity[],
    setupBySignalUuid: Map<string, string>,
  ): {
    total_trades: number;
    win_rate: string | null;
    avg_rr: string | null;
    best_setup_type: string | null;
    worst_setup_type: string | null;
    summary: PeriodReviewDto['summary'];
    high_risk_patterns: string[];
    execution_biases: string[];
  } {
    const totalTrades = trades.length;
    const winningTrades = trades.filter((item) => item.result_label === 'tp_hit');
    const rrValues = trades
      .map((item) => (item.rr_realized ? Number(item.rr_realized) : null))
      .filter((value): value is number => value !== null && Number.isFinite(value));
    const winRate =
      totalTrades === 0 ? null : (winningTrades.length / totalTrades).toFixed(4);
    const avgRr =
      rrValues.length === 0
        ? null
        : (rrValues.reduce((sum, value) => sum + value, 0) / rrValues.length).toFixed(4);
    const setupStats = new Map<
      string,
      {
        total: number;
        wins: number;
      }
    >();
    const unplannedTrades = trades.filter((item) => item.followed_plan === false);

    for (const trade of trades) {
      const setupType =
        (trade.signal_uuid ? setupBySignalUuid.get(trade.signal_uuid) : null) ?? 'unknown_setup';
      const current = setupStats.get(setupType) ?? {
        total: 0,
        wins: 0,
      };

      current.total += 1;

      if (trade.result_label === 'tp_hit') {
        current.wins += 1;
      }

      setupStats.set(setupType, current);
    }

    const rankedSetups = [...setupStats.entries()]
      .map(([setupType, stats]) => ({
        setupType,
        total: stats.total,
        winRate: stats.total === 0 ? 0 : stats.wins / stats.total,
      }))
      .sort((left, right) => {
        if (right.winRate !== left.winRate) {
          return right.winRate - left.winRate;
        }

        return right.total - left.total;
      });
    const bestSetupType = rankedSetups[0]?.setupType ?? null;
    const worstSetupType = rankedSetups.at(-1)?.setupType ?? null;
    const periodLabel = reviewType === 'weekly' ? '本周' : '本月';
    const highRiskPatterns: string[] = [];
    const executionBiases: string[] = [];

    if (worstSetupType) {
      highRiskPatterns.push(`${worstSetupType} 在当前周期表现偏弱，需要降低预期。`);
    }

    if (trades.some((item) => item.result_label === 'sl_hit')) {
      highRiskPatterns.push('止损交易占比偏高，说明入场筛选仍需更严格。');
    }

    if (unplannedTrades.length > 0) {
      executionBiases.push(`共有 ${unplannedTrades.length} 笔交易未完全按计划执行。`);
    }

    if (trades.some((item) => item.result_label === 'manual_exit')) {
      executionBiases.push('存在手动离场记录，建议复盘离场是否过早或偏情绪化。');
    }

    return {
      total_trades: totalTrades,
      win_rate: winRate,
      avg_rr: avgRr,
      best_setup_type: bestSetupType,
      worst_setup_type: worstSetupType,
      summary: {
        overview: `${periodLabel}共完成 ${totalTrades} 笔已闭合交易，胜率 ${this.toPercentText(winRate)}，平均 RR ${avgRr ?? '暂无'}。`,
        strongest_edge: bestSetupType
          ? `${bestSetupType} 是当前周期表现最稳的模型。`
          : '当前周期样本不足，暂时没有明确优势模型。',
        weakest_edge: worstSetupType
          ? `${worstSetupType} 是当前周期需要重点复盘的弱势模型。`
          : '当前周期样本不足，暂时没有明确弱势模型。',
      },
      high_risk_patterns:
        highRiskPatterns.length > 0 ? highRiskPatterns : ['当前周期暂无明显高风险模式。'],
      execution_biases:
        executionBiases.length > 0 ? executionBiases : ['当前周期执行偏差不明显。'],
    };
  }

  private toStringArray(input: unknown): string[] {
    return Array.isArray(input)
      ? input.filter((item): item is string => typeof item === 'string')
      : [];
  }

  private toPercentText(value: string | null): string {
    if (!value) {
      return '暂无';
    }

    return `${Math.round(Number(value) * 100)}%`;
  }

  private buildCurrentWeekRange(): { start: Date; end: Date } {
    const now = new Date();
    const currentDay = now.getUTCDay();
    const dayOffset = currentDay === 0 ? 6 : currentDay - 1;
    const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
    start.setUTCDate(start.getUTCDate() - dayOffset);
    const end = new Date(start);
    end.setUTCDate(end.getUTCDate() + 6);
    end.setUTCHours(23, 59, 59, 999);

    return { start, end };
  }

  private buildCurrentMonthRange(): { start: Date; end: Date } {
    const now = new Date();
    const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
    const end = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0, 23, 59, 59, 999),
    );

    return { start, end };
  }
}
