import { AnalysisClient } from '../src/modules/analysis/analysis.client';
import { RealtimePublisherService } from '../src/modules/realtime/realtime-publisher.service';
import { SettingService } from '../src/modules/setting/setting.service';
import { SignalRecalculateProcessor } from '../src/modules/signal/signal-recalculate.processor';

describe('SignalRecalculateProcessor', () => {
  it('maps queue payload into the fixed analysis request shape', async () => {
    const analyze = jest.fn().mockResolvedValue({
      symbol: 'BTCUSDT',
      timeframe: '15m',
      accepted: true,
      pipeline_stage: 'completed',
      candidate: null,
      score: null,
    });

    const processor = new SignalRecalculateProcessor({
      analyze,
    } as unknown as AnalysisClient);

    await processor.process({
      symbol: 'BTCUSDT',
    });

    expect(analyze).toHaveBeenCalledWith({
      symbol: 'BTCUSDT',
      timeframe: '15m',
      trigger: 'api_recalculate',
      sync_history: false,
      history_limit: 500,
      timeframes: ['4h', '1h', '15m', '5m'],
    });
  });

  it('uses configured active timeframes when settings are available', async () => {
    const analyze = jest.fn().mockResolvedValue({
      symbol: 'BTCUSDT',
      timeframe: '15m',
      accepted: true,
      pipeline_stage: 'completed',
      candidate: null,
      score: null,
    });

    const processor = new SignalRecalculateProcessor(
      {
        analyze,
      } as unknown as AnalysisClient,
      {
        getActiveTimeframes: jest.fn().mockResolvedValue(['1h', '15m']),
      } as unknown as Pick<SettingService, 'getActiveTimeframes'>,
    );

    await processor.process({
      symbol: 'BTCUSDT',
    });

    expect(analyze).toHaveBeenCalledWith({
      symbol: 'BTCUSDT',
      timeframe: '15m',
      trigger: 'api_recalculate',
      sync_history: false,
      history_limit: 500,
      timeframes: ['1h', '15m'],
    });
  });

  it('filters unsupported configured timeframes before calling analysis', async () => {
    const analyze = jest.fn().mockResolvedValue({
      symbol: 'BTCUSDT',
      timeframe: '15m',
      accepted: true,
      pipeline_stage: 'completed',
      candidate: null,
      score: null,
    });

    const processor = new SignalRecalculateProcessor(
      {
        analyze,
      } as unknown as AnalysisClient,
      {
        getActiveTimeframes: jest.fn().mockResolvedValue(['30m', '1h', '15m', '1d']),
      } as unknown as Pick<SettingService, 'getActiveTimeframes'>,
    );

    await processor.process({
      symbol: 'BTCUSDT',
    });

    expect(analyze).toHaveBeenCalledWith({
      symbol: 'BTCUSDT',
      timeframe: '15m',
      trigger: 'api_recalculate',
      sync_history: false,
      history_limit: 500,
      timeframes: ['1h', '15m'],
    });
  });

  it('enqueues Telegram evaluation when analysis returns a candidate signal', async () => {
    const analyze = jest.fn().mockResolvedValue({
      symbol: 'BTCUSDT',
      timeframe: '15m',
      accepted: true,
      pipeline_stage: 'completed',
      candidate: {
        signal_uuid: 'sig_btc_1',
      },
      score: {
        final_score: '74.0000',
      },
    });
    const enqueueSignalPush = jest.fn().mockResolvedValue(undefined);

    const processor = new SignalRecalculateProcessor(
      {
        analyze,
      } as unknown as AnalysisClient,
      undefined,
      {
        enqueueSignalPush,
      },
    );

    await processor.process({
      symbol: 'BTCUSDT',
    });

    expect(enqueueSignalPush).toHaveBeenCalledWith('sig_btc_1');
  });

  it('publishes an environment change event after analysis completes', async () => {
    const analyze = jest.fn().mockResolvedValue({
      symbol: 'ETHUSDT',
      timeframe: '15m',
      accepted: true,
      pipeline_stage: 'completed',
      environment_snapshot: {
        symbol: 'ETHUSDT',
        environment_label: 'uptrend_strong',
      },
      candidate: null,
      score: null,
    });
    const publishEnvironmentChanged = jest.fn().mockResolvedValue(undefined);

    const processor = new SignalRecalculateProcessor(
      {
        analyze,
      } as unknown as AnalysisClient,
      undefined,
      undefined,
      {
        publishEnvironmentChanged,
      } as Pick<RealtimePublisherService, 'publishEnvironmentChanged'>,
    );

    await processor.process({
      symbol: 'ETHUSDT',
    });

    expect(publishEnvironmentChanged).toHaveBeenCalledWith({
      symbol: 'ETHUSDT',
      old_label: null,
      new_label: 'uptrend_strong',
      timestamp: expect.any(String),
    });
  });
});
