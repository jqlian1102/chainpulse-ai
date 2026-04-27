import { ConfigService } from '@nestjs/config';

import { AnalysisClient } from '../src/modules/analysis/analysis.client';

describe('AnalysisClient', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('retries once before succeeding', async () => {
    const fetchMock = jest
      .spyOn(global, 'fetch')
      .mockRejectedValueOnce(new Error('temporary failure'))
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          status: 'ok',
          data: {
            symbol: 'BTCUSDT',
            timeframe: '15m',
            accepted: true,
            pipeline_stage: 'completed',
            candidate: null,
            score: null,
          },
        }),
      } as Response);

    const client = new AnalysisClient(
      new ConfigService({
        ANALYSIS_ENGINE_URL: 'http://analysis:8100',
      }),
    );

    const result = await client.analyze({
      symbol: 'BTCUSDT',
      timeframe: '15m',
      trigger: 'api_recalculate',
      sync_history: false,
      history_limit: 500,
      timeframes: ['4h', '1h', '15m', '5m'],
    });

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(result.accepted).toBe(true);
    expect(result.pipeline_stage).toBe('completed');
  });

  it('surfaces structured analysis error messages', async () => {
    const fetchMock = jest.spyOn(global, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({
        status: 'error',
        data: {
          pipeline_stage: 'internal_error',
          error: {
            message: 'indicator_snapshots missing required columns',
          },
        },
      }),
    } as Response);

    const client = new AnalysisClient(
      new ConfigService({
        ANALYSIS_ENGINE_URL: 'http://analysis:8100',
      }),
    );

    await expect(
      client.analyze({
        symbol: 'BTCUSDT',
        timeframe: '15m',
        trigger: 'api_recalculate',
        sync_history: false,
        history_limit: 500,
        timeframes: ['4h', '1h', '15m', '5m'],
      }),
    ).rejects.toThrow('indicator_snapshots missing required columns');

    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
