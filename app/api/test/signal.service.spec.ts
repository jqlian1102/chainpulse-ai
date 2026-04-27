import { ConflictException, NotFoundException } from '@nestjs/common';
import { Queue } from 'bullmq';
import { Repository } from 'typeorm';

import { SettingService } from '../src/modules/setting/setting.service';
import { SignalCandidateEntity } from '../src/modules/signal/signal-candidate.entity';
import { SignalEventEntity } from '../src/modules/signal/signal-event.entity';
import { SignalScoreBreakdownEntity } from '../src/modules/signal/signal-score-breakdown.entity';
import { SignalService } from '../src/modules/signal/signal.service';

describe('SignalService', () => {
  function createService(options?: {
    signalRepository?: Partial<Repository<SignalCandidateEntity>>;
    signalEventRepository?: Partial<Repository<SignalEventEntity>>;
    scoreBreakdownRepository?: Partial<Repository<SignalScoreBreakdownEntity>>;
    signalRecalculateQueue?: Partial<Queue<{ symbol: string }>>;
    settingService?: Partial<SettingService>;
  }): SignalService {
    return new SignalService(
      options?.signalRepository as Repository<SignalCandidateEntity>,
      options?.signalEventRepository as Repository<SignalEventEntity>,
      options?.scoreBreakdownRepository as Repository<SignalScoreBreakdownEntity>,
      options?.signalRecalculateQueue as Queue<{ symbol: string }>,
      (options?.settingService ??
        ({
          getActiveSymbols: jest.fn().mockResolvedValue(['BTCUSDT', 'ETHUSDT']),
        } as Partial<SettingService>)) as SettingService,
    );
  }

  it('returns richer signal detail including score breakdown rows', async () => {
    const signal = {
      signal_uuid: 'sig_btc_20260408_001',
      symbol: 'BTCUSDT',
      setup_type: 'trend_pullback',
      direction: 'long',
      environment_label: 'uptrend_strong',
      context_4h: 'uptrend_strong',
      context_1h: 'uptrend_strong',
      context_15m: 'pullback_in_uptrend',
      context_5m: 'trigger_pending',
      alignment_status: 'mostly_aligned',
      entry_zone_low: '84120.00000000',
      entry_zone_high: '84160.00000000',
      stop_loss: '83960.00000000',
      take_profit_1: '84520.00000000',
      take_profit_2: '84880.00000000',
      rr_estimate: '1.8000',
      rule_score: '74.0000',
      llm_score: null,
      final_score: '74.0000',
      position_hint: 'medium',
      signal_status: 'watching',
      risk_flags: ['trend_intact'],
      do_reason: 'fixture',
      no_trade_reason: null,
    } as SignalCandidateEntity;

    const service = createService({
      signalRepository: {
        findOne: jest.fn().mockResolvedValue(signal),
      },
      scoreBreakdownRepository: {
        find: jest.fn().mockResolvedValue([
          {
            score_item: 'environment',
            score_value: '18.0000',
            max_value: '20.0000',
            score_source: 'rule',
            score_reason: 'aligned',
          },
        ]),
      },
      signalEventRepository: {
        find: jest.fn().mockResolvedValue([]),
      },
    });

    const result = await service.getByUuid('sig_btc_20260408_001');

    expect(result.signal_uuid).toBe('sig_btc_20260408_001');
    expect(result.score_breakdown[0].score_item).toBe('environment');
    expect(result.context_15m).toBe('pullback_in_uptrend');
  });

  it('filters for high-priority active signals', async () => {
    const qb = {
      andWhere: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      getMany: jest.fn().mockResolvedValue([
        {
          signal_uuid: 'sig_btc_20260408_009',
          signal_status: 'watching',
          final_score: '82.0000',
        },
      ]),
    };

    const service = createService({
      signalRepository: {
        createQueryBuilder: jest.fn().mockReturnValue(qb),
      },
      signalEventRepository: {
        find: jest.fn().mockResolvedValue([]),
      },
      scoreBreakdownRepository: {
        find: jest.fn().mockResolvedValue([]),
      },
    });

    const result = await service.getHighPriority({
      symbol: 'BTCUSDT',
    });

    expect(qb.getMany).toHaveBeenCalled();
    expect(result[0].signal_uuid).toBe('sig_btc_20260408_009');
  });

  it('throws when the signal does not exist', async () => {
    const service = createService({
      signalRepository: {
        findOne: jest.fn().mockResolvedValue(null),
      },
      signalEventRepository: {
        find: jest.fn().mockResolvedValue([]),
      },
      scoreBreakdownRepository: {
        find: jest.fn().mockResolvedValue([]),
      },
    });

    await expect(service.getByUuid('missing')).rejects.toBeInstanceOf(NotFoundException);
  });

  it('marks a watching signal as user_skipped and writes an event', async () => {
    const signal = {
      signal_uuid: 'sig_btc_20260408_001',
      signal_status: 'watching',
      trigger_status: 'trigger_pending',
    } as SignalCandidateEntity;
    const saveSignal = jest.fn().mockResolvedValue(signal);
    const createEvent = jest.fn().mockImplementation((payload) => payload);
    const saveEvent = jest.fn().mockResolvedValue(undefined);

    const service = createService({
      signalRepository: {
        findOne: jest.fn().mockResolvedValue(signal),
        save: saveSignal as never,
      },
      signalEventRepository: {
        find: jest.fn().mockResolvedValue([]),
        create: createEvent as never,
        save: saveEvent as never,
      },
      scoreBreakdownRepository: {
        find: jest.fn().mockResolvedValue([]),
      },
    });

    const result = await service.skip('sig_btc_20260408_001');

    expect(result).toEqual({
      signal_uuid: 'sig_btc_20260408_001',
      signal_status: 'user_skipped',
    });
    expect(saveSignal).toHaveBeenCalledWith(
      expect.objectContaining({
        signal_status: 'user_skipped',
      }),
    );
    expect(saveEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        event_type: 'signal_skipped',
        from_status: 'watching',
        to_status: 'user_skipped',
      }),
    );
  });

  it('rejects skip when the signal is not watching', async () => {
    const service = createService({
      signalRepository: {
        findOne: jest.fn().mockResolvedValue({
          signal_uuid: 'sig_btc_20260408_002',
          signal_status: 'triggered',
        }),
      },
      signalEventRepository: {
        find: jest.fn().mockResolvedValue([]),
      },
      scoreBreakdownRepository: {
        find: jest.fn().mockResolvedValue([]),
      },
    });

    await expect(service.skip('sig_btc_20260408_002')).rejects.toBeInstanceOf(
      ConflictException,
    );
  });
});
