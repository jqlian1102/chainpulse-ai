import { NotFoundException } from '@nestjs/common';

import { JobsService } from '../src/modules/jobs/jobs.service';

describe('JobsService', () => {
  function createService(overrides?: {
    signalGetJob?: (jobId: string) => Promise<{
      id: string;
      processedOn?: number;
      finishedOn?: number;
      getState: () => Promise<string>;
    } | null>;
    reviewGetJob?: (jobId: string) => Promise<{
      id: string;
      processedOn?: number;
      finishedOn?: number;
      getState: () => Promise<string>;
    } | null>;
  }): JobsService {
    return new JobsService(
      {
        getJob: overrides?.signalGetJob ?? (async () => null),
      },
      {
        getJob: overrides?.reviewGetJob ?? (async () => null),
      },
    );
  }

  it('maps waiting jobs to queued', async () => {
    const service = createService({
      signalGetJob: async (jobId) => ({
        id: jobId,
        getState: async () => 'waiting',
      }),
    });

    const result = await service.getById('job_1');

    expect(result).toEqual({
      job_id: 'job_1',
      status: 'queued',
      started_at: null,
      finished_at: null,
      failed_reason: null,
      result: null,
    });
  });

  it('maps active jobs to running', async () => {
    const service = createService({
      signalGetJob: async (jobId) => ({
        id: jobId,
        processedOn: Date.parse('2026-04-08T12:00:00.000Z'),
        getState: async () => 'active',
      }),
    });

    const result = await service.getById('job_2');

    expect(result.status).toBe('running');
    expect(result.started_at).toBe('2026-04-08T12:00:00.000Z');
    expect(result.finished_at).toBeNull();
  });

  it('maps completed jobs to success', async () => {
    const service = createService({
      signalGetJob: async (jobId) => ({
        id: jobId,
        processedOn: Date.parse('2026-04-08T12:00:00.000Z'),
        finishedOn: Date.parse('2026-04-08T12:00:03.000Z'),
        getState: async () => 'completed',
      }),
    });

    const result = await service.getById('job_3');

    expect(result.status).toBe('success');
    expect(result.finished_at).toBe('2026-04-08T12:00:03.000Z');
  });

  it('includes recalculation result details for completed signal jobs', async () => {
    const service = createService({
      signalGetJob: async (jobId) => ({
        id: jobId,
        processedOn: Date.parse('2026-04-08T12:00:00.000Z'),
        finishedOn: Date.parse('2026-04-08T12:00:03.000Z'),
        getState: async () => 'completed',
        returnvalue: {
          symbol: 'BTCUSDT',
          timeframe: '15m',
          accepted: true,
          pipeline_stage: 'completed_without_candidate',
          environment_snapshot: {
            environment_label: 'uptrend_strong',
          },
          candidate: null,
          score: null,
        },
      }),
    });

    const result = await service.getById('job_4');

    expect(result.result).toEqual({
      symbol: 'BTCUSDT',
      timeframe: '15m',
      accepted: true,
      pipeline_stage: 'completed_without_candidate',
      has_candidate: false,
      signal_uuid: null,
      setup_type: null,
      final_score: null,
      environment_label: 'uptrend_strong',
    });
  });

  it('throws when the job does not exist', async () => {
    const service = createService();

    await expect(service.getById('missing')).rejects.toBeInstanceOf(NotFoundException);
  });

  it('reads review jobs from the review queue when the prefixed job id is used', async () => {
    const service = createService({
      reviewGetJob: async (jobId) => ({
        id: jobId,
        processedOn: Date.parse('2026-04-09T04:00:00.000Z'),
        finishedOn: Date.parse('2026-04-09T04:00:05.000Z'),
        getState: async () => 'completed',
      }),
    });

    const result = await service.getById('trade-review:11');

    expect(result).toEqual({
      job_id: 'trade-review:11',
      status: 'success',
      started_at: '2026-04-09T04:00:00.000Z',
      finished_at: '2026-04-09T04:00:05.000Z',
      failed_reason: null,
      result: null,
    });
  });
});
