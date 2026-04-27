import { ConflictException, NotFoundException } from '@nestjs/common';
import { Queue } from 'bullmq';
import { In, Repository } from 'typeorm';

import { KnowledgeService } from '../src/modules/knowledge/knowledge.service';
import { LlmService } from '../src/modules/llm/llm.service';
import { PeriodReviewEntity } from '../src/modules/review/period-review.entity';
import { SignalCandidateEntity } from '../src/modules/signal/signal-candidate.entity';
import { TradeExecutionEntity } from '../src/modules/trade/trade-execution.entity';
import { ReviewService } from '../src/modules/review/review.service';
import { TradeReviewEntity } from '../src/modules/review/trade-review.entity';

describe('ReviewService', () => {
  function createService(options?: {
    tradeReviewRepository?: Partial<Repository<TradeReviewEntity>>;
    periodReviewRepository?: Partial<Repository<PeriodReviewEntity>>;
    tradeRepository?: Partial<Repository<TradeExecutionEntity>>;
    signalRepository?: Partial<Repository<SignalCandidateEntity>>;
    tradeReviewQueue?: Partial<Queue<{ tradeUuid: string }>>;
    llmService?: Partial<LlmService>;
    knowledgeService?: Partial<KnowledgeService>;
  }): ReviewService {
    return new ReviewService(
      options?.tradeReviewRepository as Repository<TradeReviewEntity>,
      options?.periodReviewRepository as Repository<PeriodReviewEntity>,
      options?.tradeRepository as Repository<TradeExecutionEntity>,
      options?.signalRepository as Repository<SignalCandidateEntity>,
      options?.tradeReviewQueue as Queue<{ tradeUuid: string }>,
      options?.llmService as LlmService,
      options?.knowledgeService as KnowledgeService,
    );
  }

  it('enqueues a closed trade review job', async () => {
    const add = jest.fn().mockResolvedValue({ id: '17' });
    const service = createService({
      tradeRepository: {
        findOne: jest.fn().mockResolvedValue({
          trade_uuid: 'trade_001',
          result_label: 'tp_hit',
        }),
      },
      periodReviewRepository: {
        findOne: jest.fn(),
      },
      tradeReviewQueue: {
        add: add as never,
      },
      knowledgeService: {
        enqueuePeriodKnowledgeDistill: jest.fn(),
      },
    });

    const result = await service.enqueueTradeReview({
      trade_uuid: 'trade_001',
    });

    expect(result).toEqual({
      job_id: 'trade-review:17',
      status: 'queued',
    });
    expect(add).toHaveBeenCalledWith(
      'review.trade',
      { tradeUuid: 'trade_001' },
    );
  });

  it('rejects review enqueue for open trades', async () => {
    const service = createService({
      tradeRepository: {
        findOne: jest.fn().mockResolvedValue({
          trade_uuid: 'trade_001',
          result_label: null,
        }),
      },
      periodReviewRepository: {
        findOne: jest.fn(),
      },
      tradeReviewQueue: {
        add: jest.fn(),
      },
      knowledgeService: {
        enqueuePeriodKnowledgeDistill: jest.fn(),
      },
    });

    await expect(service.enqueueTradeReview({ trade_uuid: 'trade_001' })).rejects.toBeInstanceOf(
      ConflictException,
    );
  });

  it('returns the latest stored trade review', async () => {
    const service = createService({
      tradeReviewRepository: {
        findOne: jest.fn().mockResolvedValue({
          trade_uuid: 'trade_001',
          review_time: new Date('2026-04-09T04:00:00.000Z'),
          execution_quality: 'good',
          outcome_quality: 'good',
          model_effectiveness: '模型逻辑整体成立。',
          ai_summary: '盈利主要来自顺势环境与执行一致。',
          key_lesson: '继续等待确认后入场。',
          improvement_suggestions: '下次保留分批止盈记录。',
          tags: ['trend_pullback', 'tp_hit'],
          review_status: 'completed',
          created_at: new Date('2026-04-09T04:00:01.000Z'),
        }),
      },
      periodReviewRepository: {
        findOne: jest.fn(),
      },
      tradeRepository: {
        findOne: jest.fn(),
      },
      signalRepository: {
        findOne: jest.fn(),
      },
      tradeReviewQueue: {
        add: jest.fn(),
      },
      llmService: {
        generateTradeReview: jest.fn(),
      },
      knowledgeService: {
        enqueuePeriodKnowledgeDistill: jest.fn(),
      },
    });

    const result = await service.getTradeReview('trade_001');

    expect(result.trade_uuid).toBe('trade_001');
    expect(result.review_summary).toContain('盈利');
    expect(result.tags).toEqual(['trend_pullback', 'tp_hit']);
  });

  it('processes a closed trade and persists a review', async () => {
    const save = jest.fn().mockImplementation(async (value) => ({
      ...value,
      created_at: new Date('2026-04-09T04:00:05.000Z'),
    }));

    const service = createService({
      tradeReviewRepository: {
        create: jest.fn().mockImplementation((value) => value),
        save: save as never,
      },
      periodReviewRepository: {
        findOne: jest.fn(),
      },
      tradeRepository: {
        findOne: jest.fn().mockResolvedValue({
          trade_uuid: 'trade_001',
          signal_uuid: 'sig_001',
          symbol: 'BTCUSDT',
          direction: 'long',
          entry_price: '84310.00000000',
          exit_price: '84860.00000000',
          stop_loss: '83980.00000000',
          take_profit: '84850.00000000',
          pnl_percent: '0.6500',
          rr_realized: '1.9000',
          followed_plan: true,
          execution_notes: '按计划进场',
          result_label: 'tp_hit',
        }),
      },
      signalRepository: {
        findOne: jest.fn().mockResolvedValue({
          setup_type: 'trend_pullback',
          environment_label: 'uptrend_strong',
          context_4h: 'uptrend_strong',
          context_1h: 'uptrend_strong',
          context_15m: 'pullback_in_uptrend',
          context_5m: 'trigger_pending',
          alignment_status: 'mostly_aligned',
        }),
      },
      tradeReviewQueue: {
        add: jest.fn(),
      },
      llmService: {
        generateTradeReview: jest.fn().mockResolvedValue({
          review_summary: '盈利主要来自顺势环境与计划执行一致。',
          model_effectiveness: '趋势回踩模型在本次环境中有效。',
          execution_quality: 'good',
          outcome_quality: 'good',
          key_lesson: '保持确认后入场的节奏。',
          next_time_suggestion: '继续记录分批止盈执行。',
          tags: ['trend_pullback', 'tp_hit'],
          run_status: 'fallback',
        }),
      },
      knowledgeService: {
        enqueuePeriodKnowledgeDistill: jest.fn(),
      },
    });

    const result = await service.processTradeReviewJob('trade_001');

    expect(result.trade_uuid).toBe('trade_001');
    expect(result.review_status).toBe('completed');
    expect(save).toHaveBeenCalledWith(
      expect.objectContaining({
        trade_uuid: 'trade_001',
        ai_summary: '盈利主要来自顺势环境与计划执行一致。',
      }),
    );
  });

  it('throws when the stored review is missing', async () => {
    const service = createService({
      tradeReviewRepository: {
        findOne: jest.fn().mockResolvedValue(null),
      },
      periodReviewRepository: {
        findOne: jest.fn(),
      },
      tradeRepository: {
        findOne: jest.fn(),
      },
      signalRepository: {
        findOne: jest.fn(),
      },
      tradeReviewQueue: {
        add: jest.fn(),
      },
      llmService: {
        generateTradeReview: jest.fn(),
      },
      knowledgeService: {
        enqueuePeriodKnowledgeDistill: jest.fn(),
      },
    });

    await expect(service.getTradeReview('missing')).rejects.toBeInstanceOf(NotFoundException);
  });

  it('builds and caches a weekly period review from closed trades', async () => {
    const save = jest.fn().mockImplementation(async (value) => ({
      id: '17',
      ...value,
      created_at: new Date('2026-04-09T10:00:00.000Z'),
    }));
    const tradeFind = jest.fn().mockResolvedValue([
      {
        trade_uuid: 'trade_001',
        signal_uuid: 'sig_001',
        symbol: 'BTCUSDT',
        direction: 'long',
        followed_plan: true,
        rr_realized: '1.9000',
        result_label: 'tp_hit',
        exited_at: new Date('2026-04-07T10:00:00.000Z'),
      },
      {
        trade_uuid: 'trade_002',
        signal_uuid: 'sig_002',
        symbol: 'ETHUSDT',
        direction: 'short',
        followed_plan: false,
        rr_realized: '-1.0000',
        result_label: 'sl_hit',
        exited_at: new Date('2026-04-08T11:00:00.000Z'),
      },
    ]);
    const signalFind = jest.fn().mockResolvedValue([
      { signal_uuid: 'sig_001', setup_type: 'trend_pullback' },
      { signal_uuid: 'sig_002', setup_type: 'breakout_confirm' },
    ]);
    const enqueuePeriodKnowledgeDistill = jest.fn().mockResolvedValue(undefined);

    const service = createService({
      tradeReviewRepository: {
        findOne: jest.fn(),
      },
      periodReviewRepository: {
        findOne: jest.fn().mockResolvedValue(null),
        create: jest.fn().mockImplementation((value) => value),
        save: save as never,
      },
      tradeRepository: {
        find: tradeFind as never,
      },
      signalRepository: {
        find: signalFind as never,
      },
      tradeReviewQueue: {
        add: jest.fn(),
      },
      llmService: {
        generateTradeReview: jest.fn(),
      },
      knowledgeService: {
        enqueuePeriodKnowledgeDistill: enqueuePeriodKnowledgeDistill as never,
      },
    });

    const result = await service.getPeriodReview({
      type: 'weekly',
      start: '2026-04-07T00:00:00.000Z',
      end: '2026-04-13T23:59:59.000Z',
    });

    expect(result.review_type).toBe('weekly');
    expect(result.total_trades).toBe(2);
    expect(result.win_rate).toBe('0.5000');
    expect(result.avg_rr).toBe('0.4500');
    expect(result.best_setup_type).toBe('trend_pullback');
    expect(result.worst_setup_type).toBe('breakout_confirm');
    expect(result.high_risk_patterns.length).toBeGreaterThan(0);
    expect(result.execution_biases.length).toBeGreaterThan(0);
    expect(save).toHaveBeenCalledWith(
      expect.objectContaining({
        review_type: 'weekly',
        total_trades: 2,
      }),
    );
    expect(enqueuePeriodKnowledgeDistill).toHaveBeenCalledWith('17');
    expect(tradeFind).toHaveBeenCalled();
    expect(signalFind).toHaveBeenCalledWith({
      where: {
        signal_uuid: In(['sig_001', 'sig_002']),
      },
    });
  });
});
