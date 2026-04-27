import { NotFoundException } from '@nestjs/common';
import { Repository } from 'typeorm';

import { LlmAuditService } from '../src/modules/llm/llm-audit.service';
import { LlmRunEntity } from '../src/modules/llm/llm-run.entity';

describe('LlmAuditService', () => {
  function createService(options?: {
    llmRunRepository?: Partial<Repository<LlmRunEntity>>;
  }): LlmAuditService {
    return new LlmAuditService(options?.llmRunRepository as Repository<LlmRunEntity>);
  }

  it('lists llm runs with filters and pagination', async () => {
    const findAndCount = jest.fn().mockResolvedValue([
      [
        {
          run_uuid: 'llm_run_1',
          task_type: 'signal_judge',
          related_entity_type: 'signal',
          related_entity_id: 'sig_1',
          model_name: 'gpt-4o',
          prompt_version: 'signal_judge_v1',
          status: 'success',
          token_in: 100,
          token_out: 50,
          latency_ms: 1200,
          error_message: null,
          created_at: new Date('2026-04-09T10:00:00.000Z'),
        },
      ],
      1,
    ]);

    const service = createService({
      llmRunRepository: {
        findAndCount: findAndCount as never,
      },
    });

    const result = await service.list({
      task_type: 'signal_judge',
      status: 'success',
      page: 2,
      page_size: 10,
    });

    expect(findAndCount).toHaveBeenCalledWith({
      where: {
        task_type: 'signal_judge',
        status: 'success',
      },
      order: {
        created_at: 'DESC',
      },
      skip: 10,
      take: 10,
    });
    expect(result.pagination.total).toBe(1);
    expect(result.list[0].run_uuid).toBe('llm_run_1');
  });

  it('returns llm run detail by run_uuid', async () => {
    const service = createService({
      llmRunRepository: {
        findOne: jest.fn().mockResolvedValue({
          run_uuid: 'llm_run_2',
          task_type: 'signal_card',
          related_entity_type: 'signal',
          related_entity_id: 'sig_2',
          model_name: 'gpt-4o-mini',
          prompt_version: 'signal_card_v1',
          input_payload: { symbol: 'BTCUSDT' },
          output_payload: { telegram_short_message: 'test' },
          token_in: 80,
          token_out: 35,
          latency_ms: 980,
          status: 'fallback',
          error_message: 'primary failed',
          created_at: new Date('2026-04-09T10:05:00.000Z'),
        }),
      },
    });

    const result = await service.getByRunUuid('llm_run_2');

    expect(result.run_uuid).toBe('llm_run_2');
    expect(result.input_payload).toEqual({ symbol: 'BTCUSDT' });
    expect(result.output_payload).toEqual({ telegram_short_message: 'test' });
  });

  it('throws when llm run detail does not exist', async () => {
    const service = createService({
      llmRunRepository: {
        findOne: jest.fn().mockResolvedValue(null),
      },
    });

    await expect(service.getByRunUuid('missing_run')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });
});
