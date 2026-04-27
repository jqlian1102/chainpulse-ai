import { Queue } from 'bullmq';
import { Repository } from 'typeorm';

import { LlmService } from '../src/modules/llm/llm.service';
import { KnowledgeService } from '../src/modules/knowledge/knowledge.service';
import { StrategyKnowledgeEntity } from '../src/modules/knowledge/strategy-knowledge.entity';
import { PeriodReviewEntity } from '../src/modules/review/period-review.entity';

describe('KnowledgeService', () => {
  function createService(options?: {
    knowledgeRepository?: Partial<Repository<StrategyKnowledgeEntity>>;
    periodReviewRepository?: Partial<Repository<PeriodReviewEntity>>;
    knowledgeQueue?: Partial<Queue<{ periodReviewId: string }>>;
    llmService?: Partial<LlmService>;
  }): KnowledgeService {
    return new KnowledgeService(
      options?.knowledgeRepository as Repository<StrategyKnowledgeEntity>,
      options?.periodReviewRepository as Repository<PeriodReviewEntity>,
      options?.knowledgeQueue as Queue<{ periodReviewId: string }>,
      options?.llmService as LlmService,
    );
  }

  it('enqueues a knowledge distill job for a stored period review', async () => {
    const add = jest.fn().mockResolvedValue({ id: '9' });
    const service = createService({
      periodReviewRepository: {
        findOne: jest.fn().mockResolvedValue({
          id: '17',
        }),
      },
      knowledgeQueue: {
        add: add as never,
      },
    });

    await service.enqueuePeriodKnowledgeDistill('17');

    expect(add).toHaveBeenCalledWith('knowledge.distill', {
      periodReviewId: '17',
    });
  });

  it('persists knowledge entries from a completed period review', async () => {
    const save = jest.fn().mockImplementation(async (value) =>
      (Array.isArray(value) ? value : [value]).map((item, index) => ({
        ...item,
        id: String(index + 1),
        created_at: new Date('2026-04-09T10:00:00.000Z'),
        updated_at: new Date('2026-04-09T10:00:00.000Z'),
      })),
    );
    const service = createService({
      knowledgeRepository: {
        create: jest.fn().mockImplementation((value) => value),
        save: save as never,
      },
      periodReviewRepository: {
        findOne: jest.fn().mockResolvedValue({
          id: '17',
          review_type: 'weekly',
          period_start: new Date('2026-04-07T00:00:00.000Z'),
          period_end: new Date('2026-04-13T23:59:59.000Z'),
          total_trades: 12,
          win_rate: '0.5833',
          avg_rr: '1.2400',
          best_setup_type: 'trend_pullback',
          worst_setup_type: 'breakout_confirm',
          summary: {
            overview: '本周趋势回踩更稳定。',
            strongest_edge: '趋势回踩在顺势周表现最好。',
            weakest_edge: '突破确认在震荡周偏弱。',
          },
          high_risk_patterns: ['震荡区追突破'],
          execution_biases: ['止损执行略慢'],
          review_status: 'completed',
          created_at: new Date('2026-04-09T10:00:00.000Z'),
        }),
      },
      knowledgeQueue: {
        add: jest.fn(),
      },
      llmService: {
        generateKnowledgeDistill: jest.fn().mockResolvedValue({
          knowledge_entries: [
            {
              title: '趋势回踩在顺势周表现稳定',
              knowledge_type: 'success_pattern',
              setup_type: 'trend_pullback',
              market_condition: 'uptrend_strong',
              description: '12 个样本里总体表现更稳。',
              success_pattern: '顺势回踩 + 支撑确认',
              failure_pattern: '逆势接回踩',
              suggested_action: '顺势环境优先启用 trend_pullback。',
              confidence: 'low',
            },
          ],
          run_status: 'degraded',
        }),
      },
    });

    const createdEntries = await service.processKnowledgeDistillJob('17');

    expect(createdEntries).toHaveLength(1);
    expect(save).toHaveBeenCalledWith(
      expect.arrayContaining([
        expect.objectContaining({
          knowledge_type: 'success_pattern',
          setup_type: 'trend_pullback',
          sample_size: 12,
          win_rate: '0.5833',
        }),
      ]),
    );
  });

  it('lists active knowledge entries with pagination', async () => {
    const qb = {
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      getMany: jest.fn().mockResolvedValue([
        {
          id: '1',
          knowledge_type: 'success_pattern',
          setup_type: 'trend_pullback',
          market_condition: 'uptrend_strong',
          title: '趋势回踩在顺势环境更稳',
          summary: '优先做顺势回踩。',
          success_pattern: '顺势回踩',
          failure_pattern: '逆势接刀',
          suggested_action: '顺势环境优先启用',
          sample_size: 12,
          win_rate: '0.5833',
          confidence_level: 'low',
          source_review_ids: ['17'],
          is_active: true,
          created_at: new Date('2026-04-09T10:00:00.000Z'),
          updated_at: new Date('2026-04-09T10:00:00.000Z'),
        },
      ]),
    };
    const service = createService({
      knowledgeRepository: {
        createQueryBuilder: jest.fn().mockReturnValue(qb),
      },
      periodReviewRepository: {
        findOne: jest.fn(),
      },
      knowledgeQueue: {
        add: jest.fn(),
      },
      llmService: {
        generateKnowledgeDistill: jest.fn(),
      },
    });

    const result = await service.list({
      page: 1,
      setup_type: 'trend_pullback',
    });

    expect(result.pagination.total).toBe(1);
    expect(result.list[0].title).toContain('趋势回踩');
  });

  it('deduplicates repeated knowledge entries with the same content fingerprint', async () => {
    const repeated = {
      knowledge_type: 'execution_bias',
      setup_type: null,
      market_condition: null,
      title: '执行偏差会拖累策略统计质量',
      summary: '当前周期执行偏差不明显。这些偏差会降低复盘结论的可信度。',
      success_pattern: null,
      failure_pattern: '止损执行偏慢',
      suggested_action: '继续观察样本。',
      sample_size: 0,
      win_rate: null,
      confidence_level: 'low',
      source_review_ids: ['17'],
      is_active: true,
      created_at: new Date('2026-04-09T10:00:00.000Z'),
      updated_at: new Date('2026-04-09T10:00:00.000Z'),
    };
    const qb = {
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      getMany: jest.fn().mockResolvedValue([
        { ...repeated, id: '1' },
        { ...repeated, id: '2', source_review_ids: ['18'] },
      ]),
    };
    const service = createService({
      knowledgeRepository: {
        createQueryBuilder: jest.fn().mockReturnValue(qb),
      },
      periodReviewRepository: {
        findOne: jest.fn(),
      },
      knowledgeQueue: {
        add: jest.fn(),
      },
      llmService: {
        generateKnowledgeDistill: jest.fn(),
      },
    });

    const result = await service.list({
      page: 1,
      page_size: 20,
    });

    expect(result.pagination.total).toBe(1);
    expect(result.list).toHaveLength(1);
    expect(result.list[0].id).toBe('1');
  });
});
