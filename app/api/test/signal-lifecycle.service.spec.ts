import { Queue } from 'bullmq';
import { Repository } from 'typeorm';

import { MarketCandleEntity } from '../src/modules/market/market-candle.entity';
import { RealtimePublisherService } from '../src/modules/realtime/realtime-publisher.service';
import { SettingService } from '../src/modules/setting/setting.service';
import { SignalCandidateEntity } from '../src/modules/signal/signal-candidate.entity';
import { SignalEventEntity } from '../src/modules/signal/signal-event.entity';
import { SignalLifecycleService } from '../src/modules/signal/signal-lifecycle.service';
import { TradeExecutionEntity } from '../src/modules/trade/trade-execution.entity';

describe('SignalLifecycleService', () => {
  function createService(options?: {
    signalRepository?: Partial<Repository<SignalCandidateEntity>>;
    signalEventRepository?: Partial<Repository<SignalEventEntity>>;
    marketCandleRepository?: Partial<Repository<MarketCandleEntity>>;
    tradeRepository?: Partial<Repository<TradeExecutionEntity>>;
    tradeReviewQueue?: Partial<Queue<{ tradeUuid: string }>>;
    realtimePublisher?: Partial<RealtimePublisherService>;
    settingService?: Partial<SettingService>;
  }): SignalLifecycleService {
    const defaultSettingService = {
      getSignalExpireHours: jest.fn().mockResolvedValue(4),
    };

    return new SignalLifecycleService(
      options?.signalRepository as Repository<SignalCandidateEntity>,
      options?.signalEventRepository as Repository<SignalEventEntity>,
      options?.marketCandleRepository as Repository<MarketCandleEntity>,
      options?.tradeRepository as Repository<TradeExecutionEntity>,
      options?.tradeReviewQueue as Queue<{ tradeUuid: string }>,
      options?.realtimePublisher as RealtimePublisherService,
      (options?.settingService ?? defaultSettingService) as SettingService,
    );
  }

  it('moves watching signals to triggered when the latest candle touches the entry zone', async () => {
    const signalSave = jest.fn().mockResolvedValue(undefined);
    const eventSave = jest.fn().mockResolvedValue(undefined);
    const publishSignalStatusChanged = jest.fn().mockResolvedValue(undefined);
    const signal = {
      signal_uuid: 'sig_001',
      symbol: 'BTCUSDT',
      signal_status: 'watching',
      entry_zone_low: '84200.00000000',
      entry_zone_high: '84300.00000000',
      created_at: new Date('2026-04-09T00:00:00.000Z'),
      expires_at: new Date('2026-04-09T04:00:00.000Z'),
    } as SignalCandidateEntity;

    const service = createService({
      signalRepository: {
        createQueryBuilder: jest.fn().mockReturnValue({
          where: jest.fn().mockReturnThis(),
          orderBy: jest.fn().mockReturnThis(),
          getMany: jest.fn().mockResolvedValue([signal]),
        }),
        save: signalSave as never,
      },
      signalEventRepository: {
        create: jest.fn().mockImplementation((value) => value),
        save: eventSave as never,
      },
      marketCandleRepository: {
        findOne: jest.fn().mockResolvedValue({
          symbol: 'BTCUSDT',
          timeframe: '5m',
          candle_time: new Date('2026-04-09T01:00:00.000Z'),
          high: '84320.00000000',
          low: '84190.00000000',
          close: '84260.00000000',
        }),
      },
      tradeRepository: {
        findOne: jest.fn(),
      },
      tradeReviewQueue: {
        add: jest.fn(),
      },
      realtimePublisher: {
        publishSignalStatusChanged: publishSignalStatusChanged as never,
      },
    });

    const result = await service.runMaintenanceCycle(new Date('2026-04-09T01:05:00.000Z'));

    expect(result.triggered).toBe(1);
    expect(signalSave).toHaveBeenCalledWith(
      expect.objectContaining({
        signal_status: 'triggered',
      }),
    );
    expect(eventSave).toHaveBeenCalledWith(
      expect.objectContaining({
        event_type: 'signal_triggered',
        from_status: 'watching',
        to_status: 'triggered',
      }),
    );
    expect(publishSignalStatusChanged).toHaveBeenCalledWith(
      expect.objectContaining({
        signal_uuid: 'sig_001',
        from_status: 'watching',
        to_status: 'triggered',
      }),
    );
  });

  it('closes entered long trades at tp_hit and enqueues a review job', async () => {
    const signalSave = jest.fn().mockResolvedValue(undefined);
    const tradeSave = jest.fn().mockResolvedValue(undefined);
    const eventSave = jest.fn().mockResolvedValue(undefined);
    const add = jest.fn().mockResolvedValue(undefined);
    const publishSignalStatusChanged = jest.fn().mockResolvedValue(undefined);
    const publishTradeUpdated = jest.fn().mockResolvedValue(undefined);
    const signal = {
      signal_uuid: 'sig_002',
      symbol: 'BTCUSDT',
      direction: 'long',
      signal_status: 'entered',
      stop_loss: '83980.00000000',
      take_profit_1: '84850.00000000',
      take_profit_2: '85320.00000000',
      created_at: new Date('2026-04-09T00:00:00.000Z'),
      expires_at: null,
    } as SignalCandidateEntity;
    const trade = {
      trade_uuid: 'trade_001',
      signal_uuid: 'sig_002',
      direction: 'long',
      entry_price: '84310.00000000',
      stop_loss: '83980.00000000',
      result_label: null,
    } as TradeExecutionEntity;

    const service = createService({
      signalRepository: {
        createQueryBuilder: jest.fn().mockReturnValue({
          where: jest.fn().mockReturnThis(),
          orderBy: jest.fn().mockReturnThis(),
          getMany: jest.fn().mockResolvedValue([signal]),
        }),
        save: signalSave as never,
      },
      signalEventRepository: {
        create: jest.fn().mockImplementation((value) => value),
        save: eventSave as never,
      },
      marketCandleRepository: {
        findOne: jest.fn().mockResolvedValue({
          symbol: 'BTCUSDT',
          timeframe: '5m',
          candle_time: new Date('2026-04-09T01:00:00.000Z'),
          high: '84860.00000000',
          low: '84220.00000000',
          close: '84855.00000000',
        }),
      },
      tradeRepository: {
        findOne: jest.fn().mockResolvedValue(trade),
        save: tradeSave as never,
      },
      tradeReviewQueue: {
        add: add as never,
      },
      realtimePublisher: {
        publishSignalStatusChanged: publishSignalStatusChanged as never,
        publishTradeUpdated: publishTradeUpdated as never,
      },
    });

    const result = await service.runMaintenanceCycle(new Date('2026-04-09T01:05:00.000Z'));

    expect(result.closed).toBe(1);
    expect(signalSave).toHaveBeenCalledWith(
      expect.objectContaining({
        signal_status: 'tp_hit',
      }),
    );
    expect(tradeSave).toHaveBeenCalledWith(
      expect.objectContaining({
        result_label: 'tp_hit',
        exit_price: '84850.00000000',
      }),
    );
    expect(add).toHaveBeenCalledWith('review.trade', {
      tradeUuid: 'trade_001',
    });
    expect(publishSignalStatusChanged).toHaveBeenCalledWith(
      expect.objectContaining({
        signal_uuid: 'sig_002',
        from_status: 'entered',
        to_status: 'tp_hit',
      }),
    );
    expect(publishTradeUpdated).toHaveBeenCalledWith(
      expect.objectContaining({
        trade_uuid: 'trade_001',
        result_label: 'tp_hit',
      }),
    );
    expect(eventSave).toHaveBeenCalledWith(
      expect.objectContaining({
        event_type: 'signal_tp_hit',
      }),
    );
  });

  it('expires stale watching signals once the expiry window passes', async () => {
    const signalSave = jest.fn().mockResolvedValue(undefined);
    const eventSave = jest.fn().mockResolvedValue(undefined);
    const publishSignalStatusChanged = jest.fn().mockResolvedValue(undefined);
    const signal = {
      signal_uuid: 'sig_003',
      symbol: 'ETHUSDT',
      signal_status: 'watching',
      created_at: new Date('2026-04-09T00:00:00.000Z'),
      expires_at: new Date('2026-04-09T04:00:00.000Z'),
    } as SignalCandidateEntity;

    const service = createService({
      signalRepository: {
        createQueryBuilder: jest.fn().mockReturnValue({
          where: jest.fn().mockReturnThis(),
          orderBy: jest.fn().mockReturnThis(),
          getMany: jest.fn().mockResolvedValue([signal]),
        }),
        save: signalSave as never,
      },
      signalEventRepository: {
        create: jest.fn().mockImplementation((value) => value),
        save: eventSave as never,
      },
      marketCandleRepository: {
        findOne: jest.fn().mockResolvedValue(null),
      },
      tradeRepository: {
        findOne: jest.fn(),
      },
      tradeReviewQueue: {
        add: jest.fn(),
      },
      realtimePublisher: {
        publishSignalStatusChanged: publishSignalStatusChanged as never,
      },
    });

    const result = await service.runMaintenanceCycle(new Date('2026-04-09T04:01:00.000Z'));

    expect(result.expired).toBe(1);
    expect(signalSave).toHaveBeenCalledWith(
      expect.objectContaining({
        signal_status: 'expired',
      }),
    );
    expect(eventSave).toHaveBeenCalledWith(
      expect.objectContaining({
        event_type: 'signal_expired',
        to_status: 'expired',
      }),
    );
    expect(publishSignalStatusChanged).toHaveBeenCalledWith(
      expect.objectContaining({
        signal_uuid: 'sig_003',
        from_status: 'watching',
        to_status: 'expired',
      }),
    );
  });
});
