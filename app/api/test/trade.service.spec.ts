import { ConflictException, NotFoundException } from '@nestjs/common';
import { Queue } from 'bullmq';
import { Repository } from 'typeorm';

import { RealtimePublisherService } from '../src/modules/realtime/realtime-publisher.service';
import { SettingService } from '../src/modules/setting/setting.service';
import { SignalCandidateEntity } from '../src/modules/signal/signal-candidate.entity';
import { SignalEventEntity } from '../src/modules/signal/signal-event.entity';
import { TradeExecutionEntity } from '../src/modules/trade/trade-execution.entity';
import { TradeService } from '../src/modules/trade/trade.service';

describe('TradeService', () => {
  function createService(options?: {
    tradeRepository?: Partial<Repository<TradeExecutionEntity>>;
    signalRepository?: Partial<Repository<SignalCandidateEntity>>;
    signalEventRepository?: Partial<Repository<SignalEventEntity>>;
    tradeReviewQueue?: Partial<Queue<{ tradeUuid: string }>>;
    realtimePublisher?: Partial<RealtimePublisherService>;
    settingService?: Partial<SettingService>;
  }): TradeService {
    const defaultSettingService = {
      getMinRr: jest.fn().mockResolvedValue(1.5),
      getActiveTimeframes: jest.fn().mockResolvedValue(['4h', '1h', '15m', '5m']),
    };

    return new TradeService(
      options?.tradeRepository as Repository<TradeExecutionEntity>,
      options?.signalRepository as Repository<SignalCandidateEntity>,
      options?.signalEventRepository as Repository<SignalEventEntity>,
      options?.tradeReviewQueue as Queue<{ tradeUuid: string }>,
      options?.realtimePublisher as RealtimePublisherService,
      {
        ...defaultSettingService,
        ...options?.settingService,
      } as SettingService,
    );
  }

  it('builds a manual execution preview for triggered signals', async () => {
    const service = createService({
      signalRepository: {
        findOne: jest.fn().mockResolvedValue({
          signal_uuid: 'sig_001',
          symbol: 'BTCUSDT',
          direction: 'long',
          signal_status: 'triggered',
          context_4h: 'uptrend_strong',
          environment_label: 'uptrend_strong',
          rr_estimate: '1.9',
          stop_loss: '83980.00000000',
          position_hint: 'medium',
          risk_flags: ['trend_intact'],
          entry_zone_low: '84300.00000000',
          entry_zone_high: '84320.00000000',
          take_profit_1: '84850.00000000',
          expires_at: null,
        }),
      },
    });

    const result = await service.previewExecution({
      signal_uuid: 'sig_001',
    });

    expect(result.can_execute).toBe(true);
    expect(result.execution_mode).toBe('manual_confirm');
    expect(result.suggested_entry_price).toBe('84310.00000000');
  });

  it('blocks execution preview when rr is below the configured threshold', async () => {
    const service = createService({
      signalRepository: {
        findOne: jest.fn().mockResolvedValue({
          signal_uuid: 'sig_001',
          symbol: 'BTCUSDT',
          direction: 'long',
          signal_status: 'triggered',
          context_4h: 'uptrend_strong',
          environment_label: 'uptrend_strong',
          rr_estimate: '1.2',
          stop_loss: '83980.00000000',
          position_hint: 'medium',
          risk_flags: ['trend_intact'],
          entry_zone_low: '84300.00000000',
          entry_zone_high: '84320.00000000',
          take_profit_1: '84850.00000000',
          expires_at: null,
        }),
      },
      settingService: {
        getMinRr: jest.fn().mockResolvedValue(1.5),
      },
    });

    const result = await service.previewExecution({
      signal_uuid: 'sig_001',
    });

    expect(result.can_execute).toBe(false);
    expect(result.blockers[0]).toContain('RR');
  });

  it('blocks fake break reversal execution inside a strong 4h trend', async () => {
    const service = createService({
      signalRepository: {
        findOne: jest.fn().mockResolvedValue({
          signal_uuid: 'sig_001',
          symbol: 'BTCUSDT',
          direction: 'long',
          setup_type: 'fake_break_reversal',
          signal_status: 'triggered',
          context_4h: 'uptrend_strong',
          alignment_status: 'mostly_aligned',
          environment_label: 'range_clean',
          rr_estimate: '1.9',
          stop_loss: '83980.00000000',
          position_hint: 'medium',
          risk_flags: ['reclaim_confirmed'],
          entry_zone_low: '84300.00000000',
          entry_zone_high: '84320.00000000',
          take_profit_1: '84850.00000000',
          expires_at: null,
        }),
      },
    });

    const result = await service.previewExecution({
      signal_uuid: 'sig_001',
    });

    expect(result.can_execute).toBe(false);
    expect(result.blockers).toContain('假突破反转模型不适合在 4H 强单边环境中执行。');
  });

  it('blocks execution when required model timeframes are disabled', async () => {
    const service = createService({
      signalRepository: {
        findOne: jest.fn().mockResolvedValue({
          signal_uuid: 'sig_001',
          symbol: 'BTCUSDT',
          direction: 'long',
          setup_type: 'trend_pullback',
          signal_status: 'triggered',
          context_4h: 'uptrend_weak',
          context_1h: 'uptrend_weak',
          context_15m: 'pullback_in_uptrend',
          context_5m: 'trigger_pending',
          alignment_status: 'mostly_aligned',
          environment_label: 'uptrend_weak',
          rr_estimate: '1.9',
          stop_loss: '83980.00000000',
          position_hint: 'medium',
          risk_flags: ['trend_intact'],
          entry_zone_low: '84300.00000000',
          entry_zone_high: '84320.00000000',
          take_profit_1: '84850.00000000',
          expires_at: null,
        }),
      },
      settingService: {
        getMinRr: jest.fn().mockResolvedValue(1.5),
        getActiveTimeframes: jest.fn().mockResolvedValue(['15m']),
      },
    });

    const result = await service.previewExecution({
      signal_uuid: 'sig_001',
    });

    expect(result.can_execute).toBe(false);
    expect(result.blockers).toContain(
      '当前系统未启用 4h、1h 周期，trend_pullback 模型暂不允许执行。',
    );
  });

  it('creates a trade and advances the signal to entered', async () => {
    const saveTrade = jest.fn().mockImplementation(async (value) => ({
      ...value,
      created_at: new Date('2026-04-09T02:00:00.000Z'),
      updated_at: new Date('2026-04-09T02:00:00.000Z'),
    }));
    const saveSignal = jest.fn().mockResolvedValue(undefined);
    const saveEvent = jest.fn().mockResolvedValue(undefined);
    const publishSignalStatusChanged = jest.fn().mockResolvedValue(undefined);

    const service = createService({
      tradeRepository: {
        findOne: jest
          .fn()
          .mockResolvedValueOnce(null),
        create: jest.fn().mockImplementation((value) => value),
        save: saveTrade as never,
      },
      signalRepository: {
        findOne: jest.fn().mockResolvedValue({
          signal_uuid: 'sig_001',
          symbol: 'BTCUSDT',
          direction: 'long',
          signal_status: 'triggered',
          context_4h: 'uptrend_strong',
          environment_label: 'uptrend_strong',
          rr_estimate: '1.8',
          stop_loss: '83980.00000000',
          position_hint: 'medium',
          risk_flags: ['trend_intact'],
          entry_zone_low: '84300.00000000',
          entry_zone_high: '84320.00000000',
          take_profit_1: '84850.00000000',
          expires_at: null,
        }),
        save: saveSignal as never,
      },
      signalEventRepository: {
        create: jest.fn().mockImplementation((value) => value),
        save: saveEvent as never,
      },
      tradeReviewQueue: {
        add: jest.fn(),
      },
      realtimePublisher: {
        publishSignalStatusChanged: publishSignalStatusChanged as never,
      },
    });

    const result = await service.create({
      signal_uuid: 'sig_001',
      symbol: 'BTCUSDT',
      direction: 'long',
      entered_at: '2026-04-09T02:00:00.000Z',
      entry_price: '84310.00000000',
      stop_loss: '83980.00000000',
      take_profit: '84850.00000000',
      followed_plan: true,
      execution_notes: '按计划进场',
    });

    expect(result.trade_uuid).toContain('trade_btcusdt_');
    expect(result.signal_uuid).toBe('sig_001');
    expect(saveSignal).toHaveBeenCalledWith(
      expect.objectContaining({
        signal_status: 'entered',
      }),
    );
    expect(saveEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        event_type: 'signal_entered',
        from_status: 'triggered',
        to_status: 'entered',
      }),
    );
    expect(publishSignalStatusChanged).toHaveBeenCalledWith(
      expect.objectContaining({
        signal_uuid: 'sig_001',
        from_status: 'triggered',
        to_status: 'entered',
      }),
    );
  });

  it('rejects trade creation when the source signal is missing', async () => {
    const service = createService({
      tradeRepository: {
        findOne: jest.fn(),
      },
      signalRepository: {
        findOne: jest.fn().mockResolvedValue(null),
      },
      signalEventRepository: {
        save: jest.fn(),
      },
      tradeReviewQueue: {
        add: jest.fn(),
      },
    });

    await expect(
      service.create({
        signal_uuid: 'missing',
        symbol: 'BTCUSDT',
        direction: 'long',
        entered_at: '2026-04-09T02:00:00.000Z',
        entry_price: '84310.00000000',
        stop_loss: '83980.00000000',
        take_profit: '84850.00000000',
        followed_plan: true,
        execution_notes: '按计划进场',
      }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('rejects trade creation when the signal is not triggered', async () => {
    const service = createService({
      tradeRepository: {
        findOne: jest.fn(),
      },
      signalRepository: {
        findOne: jest.fn().mockResolvedValue({
          signal_uuid: 'sig_001',
          signal_status: 'watching',
        }),
      },
      signalEventRepository: {
        save: jest.fn(),
      },
      tradeReviewQueue: {
        add: jest.fn(),
      },
    });

    await expect(
      service.create({
        signal_uuid: 'sig_001',
        symbol: 'BTCUSDT',
        direction: 'long',
        entered_at: '2026-04-09T02:00:00.000Z',
        entry_price: '84310.00000000',
        stop_loss: '83980.00000000',
        take_profit: '84850.00000000',
        followed_plan: true,
        execution_notes: '按计划进场',
      }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('rejects trade creation when execution risk guards block the signal', async () => {
    const service = createService({
      tradeRepository: {
        findOne: jest.fn(),
      },
      signalRepository: {
        findOne: jest.fn().mockResolvedValue({
          signal_uuid: 'sig_001',
          signal_status: 'triggered',
          symbol: 'BTCUSDT',
          direction: 'long',
          context_4h: 'uptrend_strong',
          environment_label: 'uptrend_strong',
          rr_estimate: '1.1',
          stop_loss: '83980.00000000',
          position_hint: 'medium',
          risk_flags: ['trend_intact'],
          entry_zone_low: '84300.00000000',
          entry_zone_high: '84320.00000000',
          take_profit_1: '84850.00000000',
          expires_at: null,
        }),
      },
      signalEventRepository: {
        save: jest.fn(),
      },
      tradeReviewQueue: {
        add: jest.fn(),
      },
    });

    await expect(
      service.create({
        signal_uuid: 'sig_001',
        symbol: 'BTCUSDT',
        direction: 'long',
        entered_at: '2026-04-09T02:00:00.000Z',
        entry_price: '84310.00000000',
        stop_loss: '83980.00000000',
        take_profit: '84850.00000000',
        followed_plan: true,
        execution_notes: '按计划进场',
      }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('rejects trade creation when request payload does not match the source signal', async () => {
    const service = createService({
      tradeRepository: {
        findOne: jest.fn(),
      },
      signalRepository: {
        findOne: jest.fn().mockResolvedValue({
          signal_uuid: 'sig_001',
          signal_status: 'triggered',
          symbol: 'SOLUSDT',
          direction: 'long',
          context_4h: 'uptrend_strong',
          environment_label: 'uptrend_strong',
          rr_estimate: '1.8',
          stop_loss: '139.80000000',
          position_hint: 'medium',
          risk_flags: ['trend_intact'],
          entry_zone_low: '143.00000000',
          entry_zone_high: '143.20000000',
          take_profit_1: '148.50000000',
          expires_at: null,
        }),
      },
      signalEventRepository: {
        save: jest.fn(),
      },
      tradeReviewQueue: {
        add: jest.fn(),
      },
    });

    await expect(
      service.create({
        signal_uuid: 'sig_001',
        symbol: 'BTCUSDT',
        direction: 'long',
        entered_at: '2026-04-09T02:00:00.000Z',
        entry_price: '84310.00000000',
        stop_loss: '83980.00000000',
        take_profit: '84850.00000000',
        followed_plan: true,
        execution_notes: '按计划进场',
      }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('updates the trade result and advances entered signals to manual_exit', async () => {
    const saveTrade = jest.fn().mockImplementation(async (value) => value);
    const saveSignal = jest.fn().mockResolvedValue(undefined);
    const saveEvent = jest.fn().mockResolvedValue(undefined);
    const add = jest.fn().mockResolvedValue(undefined);
    const publishSignalStatusChanged = jest.fn().mockResolvedValue(undefined);
    const publishTradeUpdated = jest.fn().mockResolvedValue(undefined);

    const service = createService({
      tradeRepository: {
        findOne: jest.fn().mockResolvedValue({
          trade_uuid: 'trade_001',
          signal_uuid: 'sig_001',
          symbol: 'BTCUSDT',
          direction: 'long',
          entered_at: new Date('2026-04-09T02:00:00.000Z'),
          entry_price: '84310.00000000',
          exited_at: null,
          exit_price: null,
          stop_loss: '83980.00000000',
          take_profit: '84850.00000000',
          result_label: null,
          pnl_amount: null,
          pnl_percent: null,
          rr_realized: null,
          executed_by_user: true,
          followed_plan: true,
          execution_notes: '按计划进场',
          created_at: new Date('2026-04-09T02:00:00.000Z'),
          updated_at: new Date('2026-04-09T02:00:00.000Z'),
        }),
        save: saveTrade as never,
      },
      signalRepository: {
        findOne: jest.fn().mockResolvedValue({
          signal_uuid: 'sig_001',
          signal_status: 'entered',
        }),
        save: saveSignal as never,
      },
      signalEventRepository: {
        create: jest.fn().mockImplementation((value) => value),
        save: saveEvent as never,
      },
      tradeReviewQueue: {
        add: add as never,
      },
      realtimePublisher: {
        publishSignalStatusChanged: publishSignalStatusChanged as never,
        publishTradeUpdated: publishTradeUpdated as never,
      },
    });

    const result = await service.update('trade_001', {
      exited_at: '2026-04-09T03:00:00.000Z',
      exit_price: '84420.00000000',
      result_label: 'manual_exit',
      pnl_amount: '110.00000000',
      pnl_percent: '0.1300',
      rr_realized: '0.5000',
    });

    expect(result.result_label).toBe('manual_exit');
    expect(saveSignal).toHaveBeenCalledWith(
      expect.objectContaining({
        signal_status: 'manual_exit',
      }),
    );
    expect(saveEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        event_type: 'signal_manual_exit',
        from_status: 'entered',
        to_status: 'manual_exit',
      }),
    );
    expect(add).toHaveBeenCalledWith('review.trade', {
      tradeUuid: 'trade_001',
    });
    expect(publishSignalStatusChanged).toHaveBeenCalledWith(
      expect.objectContaining({
        signal_uuid: 'sig_001',
        from_status: 'entered',
        to_status: 'manual_exit',
      }),
    );
    expect(publishTradeUpdated).toHaveBeenCalledWith(
      expect.objectContaining({
        trade_uuid: 'trade_001',
        result_label: 'manual_exit',
      }),
    );
  });

  it('filters trade lists and returns pagination metadata', async () => {
    const qb = {
      andWhere: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      skip: jest.fn().mockReturnThis(),
      take: jest.fn().mockReturnThis(),
      getManyAndCount: jest.fn().mockResolvedValue([
        [
          {
            trade_uuid: 'trade_001',
            signal_uuid: 'sig_001',
            symbol: 'BTCUSDT',
            direction: 'long',
            entered_at: new Date('2026-04-09T02:00:00.000Z'),
            entry_price: '84310.00000000',
            exited_at: null,
            exit_price: null,
            stop_loss: '83980.00000000',
            take_profit: '84850.00000000',
            result_label: 'tp_hit',
            pnl_amount: '550.00000000',
            pnl_percent: '0.6500',
            rr_realized: '1.9000',
            executed_by_user: true,
            followed_plan: true,
            execution_notes: '按计划进场',
            created_at: new Date('2026-04-09T02:00:00.000Z'),
            updated_at: new Date('2026-04-09T03:00:00.000Z'),
          },
        ],
        1,
      ]),
    };

    const service = createService({
      tradeRepository: {
        createQueryBuilder: jest.fn().mockReturnValue(qb),
      },
      signalRepository: {
        findOne: jest.fn(),
      },
      signalEventRepository: {
        save: jest.fn(),
      },
      tradeReviewQueue: {
        add: jest.fn(),
      },
    });

    const result = await service.list({
      symbol: 'BTCUSDT',
      result_label: 'tp_hit',
      page: 1,
      page_size: 20,
    });

    expect(result.pagination.total).toBe(1);
    expect(result.list[0].trade_uuid).toBe('trade_001');
    expect(qb.getManyAndCount).toHaveBeenCalled();
  });
});
