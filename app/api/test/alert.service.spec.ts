import { Queue } from 'bullmq';
import { Repository } from 'typeorm';

import { AlertEntity } from '../src/modules/alert/alert.entity';
import { AlertService } from '../src/modules/alert/alert.service';
import { TelegramClient } from '../src/modules/alert/telegram.client';
import { LlmService } from '../src/modules/llm/llm.service';
import { RealtimePublisherService } from '../src/modules/realtime/realtime-publisher.service';
import { SettingService } from '../src/modules/setting/setting.service';
import { SignalCandidateEntity } from '../src/modules/signal/signal-candidate.entity';
import { SignalEventEntity } from '../src/modules/signal/signal-event.entity';

describe('AlertService', () => {
  function createService(options?: {
    alertRepository?: Partial<Repository<AlertEntity>>;
    signalRepository?: Partial<Repository<SignalCandidateEntity>>;
    signalEventRepository?: Partial<Repository<SignalEventEntity>>;
    alertDispatchQueue?: Partial<Queue<{ alertId: string }>>;
    telegramClient?: Partial<TelegramClient>;
    llmService?: Partial<LlmService>;
    realtimePublisher?: Partial<RealtimePublisherService>;
    settingService?: Partial<SettingService>;
  }): AlertService {
    const defaultSettingService = {
      isTelegramEnabled: jest.fn().mockResolvedValue(true),
      getPushThreshold: jest.fn().mockResolvedValue(65),
      getMinRr: jest.fn().mockResolvedValue(1.5),
      getActiveTimeframes: jest.fn().mockResolvedValue(['4h', '1h', '15m', '5m']),
    };

    return new AlertService(
      options?.alertRepository as Repository<AlertEntity>,
      options?.signalRepository as Repository<SignalCandidateEntity>,
      options?.signalEventRepository as Repository<SignalEventEntity>,
      options?.alertDispatchQueue as Queue<{ alertId: string }>,
      options?.telegramClient as TelegramClient,
      options?.llmService as LlmService,
      options?.realtimePublisher as RealtimePublisherService,
      {
        ...defaultSettingService,
        ...options?.settingService,
      } as SettingService,
    );
  }

  it('enqueues an alert for a scored signal that meets push conditions', async () => {
    const add = jest.fn().mockResolvedValue(undefined);
    const create = jest.fn().mockImplementation((payload) => payload);
    const save = jest.fn().mockResolvedValue({
      id: '42',
    });
    const signalSave = jest.fn().mockResolvedValue(undefined);
    const publishSignalStatusChanged = jest.fn().mockResolvedValue(undefined);

    const service = createService({
      signalRepository: {
        findOne: jest.fn().mockResolvedValue({
          signal_uuid: 'sig_btc_1',
          symbol: 'BTCUSDT',
          setup_type: 'trend_pullback',
          direction: 'long',
          rule_score: '74.0000',
          final_score: '74.0000',
          signal_status: 'scored',
          do_reason: 'Aligned uptrend pullback',
          entry_zone_low: '84120.00000000',
          entry_zone_high: '84160.00000000',
          stop_loss: '83960.00000000',
          take_profit_1: '84520.00000000',
          take_profit_2: '84880.00000000',
          position_hint: 'medium',
          score_breakdown: {},
          context_4h: 'uptrend_strong',
          context_1h: 'uptrend_strong',
          context_15m: 'pullback_in_uptrend',
          context_5m: 'trigger_pending',
          rr_estimate: '1.8',
        }),
        save: signalSave as never,
      },
      alertRepository: {
        query: jest.fn().mockResolvedValue([]),
        create: create as never,
        save: save as never,
      },
      signalEventRepository: {
        create: jest.fn().mockImplementation((payload) => payload),
        save: jest.fn(),
      },
      alertDispatchQueue: {
        add: add as never,
      },
      telegramClient: {
        isReady: () => true,
      },
      llmService: {
        generateSignalJudge: jest.fn().mockResolvedValue({
          llm_score: 68,
          judge_label: 'cautious',
          position_hint_adjustment: 'light',
          key_risk_comment: '上方空间一般，建议先轻仓观察。',
          final_reasoning: '方向仍然一致，但短线空间一般，更适合轻仓等待后续延续确认。',
          run_status: 'degraded',
        }),
        generateSignalCard: jest.fn().mockResolvedValue({
          telegram_short_message:
            'BTCUSDT 做多 | 趋势回踩确认\n' +
            '入场 84120-84160 | 止损 83960\n' +
            '理由: 方向仍然一致，但短线空间一般，更适合轻仓等待后续延续确认。',
          web_detail_message: '详细说明',
          risk_warning_text: '风险提示',
          invalidation_explanation: '失效条件',
          run_status: 'degraded',
        }),
      },
      realtimePublisher: {
        publishSignalStatusChanged: publishSignalStatusChanged as never,
      },
      settingService: {
        isTelegramEnabled: jest.fn().mockResolvedValue(true),
      },
    });

    await service.enqueueSignalPush('sig_btc_1');

    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({
        content_text:
          'BTCUSDT 做多 | 趋势回踩确认\n' +
          '入场 84120-84160 | 止损 83960\n' +
          '理由: 方向仍然一致，但短线空间一般，更适合轻仓等待后续延续确认。',
      }),
    );
    expect(save).toHaveBeenCalled();
    expect(add).toHaveBeenCalledWith(
      'alert.dispatch',
      {
        alertId: '42',
      },
      undefined,
    );
  });

  it('skips duplicate pushes for the same symbol and reason inside two hours', async () => {
    const add = jest.fn().mockResolvedValue(undefined);
    const service = createService({
      signalRepository: {
        findOne: jest.fn().mockResolvedValue({
          signal_uuid: 'sig_btc_1',
          symbol: 'BTCUSDT',
          setup_type: 'trend_pullback',
          direction: 'long',
          push_decision: true,
          final_score: '74.0000',
          signal_status: 'judged',
          do_reason: 'Aligned uptrend pullback',
        }),
      },
      alertRepository: {
        query: jest.fn().mockResolvedValue([{ id: 'old_alert' }]),
      },
      signalEventRepository: {
        save: jest.fn(),
      },
      alertDispatchQueue: {
        add: add as never,
      },
      telegramClient: {
        isReady: () => true,
      },
      llmService: {
        generateSignalJudge: jest.fn(),
        generateSignalCard: jest.fn(),
      },
      settingService: {
        isTelegramEnabled: jest.fn().mockResolvedValue(true),
      },
    });

    await service.enqueueSignalPush('sig_btc_1');

    expect(add).not.toHaveBeenCalled();
  });

  it('keeps low-volatility breakout signals eligible for push with conservative handling', async () => {
    const add = jest.fn().mockResolvedValue(undefined);
    const signalSave = jest.fn().mockResolvedValue(undefined);
    const eventSave = jest.fn().mockResolvedValue(undefined);
    const publishSignalStatusChanged = jest.fn().mockResolvedValue(undefined);
    const create = jest.fn().mockImplementation((payload) => payload);
    const save = jest.fn().mockResolvedValue({
      id: '77',
    });

    const service = createService({
      signalRepository: {
        findOne: jest.fn().mockResolvedValue({
          signal_uuid: 'sig_btc_breakout_1',
          symbol: 'BTCUSDT',
          setup_type: 'breakout_confirm',
          direction: 'long',
          rule_score: '76.0000',
          final_score: '76.0000',
          signal_status: 'scored',
          do_reason: '等待放量突破确认。',
          entry_zone_low: '84120.00000000',
          entry_zone_high: '84160.00000000',
          stop_loss: '83960.00000000',
          take_profit_1: '84520.00000000',
          take_profit_2: '84880.00000000',
          position_hint: 'medium',
          score_breakdown: {},
          context_4h: 'uptrend_weak',
          context_1h: 'range_clean',
          context_15m: 'breakout_live',
          context_5m: 'trigger_pending',
          alignment_status: 'mostly_aligned',
          environment_label: 'range_clean',
          rr_estimate: '1.8',
          risk_flags: ['breakout_live', 'volatility_too_low'],
        }),
        save: signalSave as never,
      },
      alertRepository: {
        query: jest.fn().mockResolvedValue([]),
        create: create as never,
        save: save as never,
      },
      signalEventRepository: {
        create: jest.fn().mockImplementation((payload) => payload),
        save: eventSave as never,
      },
      alertDispatchQueue: {
        add: add as never,
      },
      telegramClient: {
        isReady: () => true,
      },
      llmService: {
        generateSignalJudge: jest.fn().mockResolvedValue({
          llm_score: 70,
          judge_label: 'approve',
          position_hint_adjustment: 'light',
          key_risk_comment: '结构仍成立，但需要程序侧二次筛选。',
          final_reasoning: '结构成立，但当前波动率不足，等待更明确确认更稳。',
          run_status: 'degraded',
        }),
        generateSignalCard: jest.fn().mockResolvedValue({
          telegram_short_message: 'BTCUSDT 突破观察信号',
          web_detail_message: '详细说明',
          risk_warning_text: '低波动风险',
          invalidation_explanation: '失效条件',
          run_status: 'degraded',
        }),
      },
      realtimePublisher: {
        publishSignalStatusChanged: publishSignalStatusChanged as never,
      },
    });

    await service.enqueueSignalPush('sig_btc_breakout_1');

    expect(signalSave).toHaveBeenCalledWith(
      expect.objectContaining({
        signal_status: 'judged',
        position_hint: 'light',
        push_decision: true,
      }),
    );
    expect(signalSave).not.toHaveBeenCalledWith(
      expect.objectContaining({
        signal_status: 'invalidated',
      }),
    );
    expect(create).toHaveBeenCalled();
    expect(save).toHaveBeenCalled();
    expect(add).toHaveBeenCalledWith(
      'alert.dispatch',
      {
        alertId: '77',
      },
      undefined,
    );
  });

  it('blocks push when the 1h context is strongly conflicted with the trade direction', async () => {
    const add = jest.fn().mockResolvedValue(undefined);
    const signalSave = jest.fn().mockResolvedValue(undefined);
    const eventSave = jest.fn().mockResolvedValue(undefined);
    const publishSignalStatusChanged = jest.fn().mockResolvedValue(undefined);

    const service = createService({
      signalRepository: {
        findOne: jest.fn().mockResolvedValue({
          signal_uuid: 'sig_btc_conflict_1',
          symbol: 'BTCUSDT',
          setup_type: 'trend_pullback',
          direction: 'long',
          rule_score: '74.0000',
          final_score: '74.0000',
          signal_status: 'scored',
          do_reason: '趋势回踩等待延续。',
          entry_zone_low: '84120.00000000',
          entry_zone_high: '84160.00000000',
          stop_loss: '83960.00000000',
          take_profit_1: '84520.00000000',
          take_profit_2: '84880.00000000',
          position_hint: 'medium',
          score_breakdown: {},
          context_4h: 'uptrend_weak',
          context_1h: 'downtrend_strong',
          context_15m: 'pullback_in_uptrend',
          context_5m: 'trigger_pending',
          alignment_status: 'mostly_aligned',
          environment_label: 'conflict_zone',
          rr_estimate: '1.8',
          risk_flags: ['trend_intact'],
        }),
        save: signalSave as never,
      },
      alertRepository: {
        query: jest.fn().mockResolvedValue([]),
        create: jest.fn().mockImplementation((payload) => payload),
        save: jest.fn(),
      },
      signalEventRepository: {
        create: jest.fn().mockImplementation((payload) => payload),
        save: eventSave as never,
      },
      alertDispatchQueue: {
        add: add as never,
      },
      telegramClient: {
        isReady: () => true,
      },
      llmService: {
        generateSignalJudge: jest.fn().mockResolvedValue({
          llm_score: 69,
          judge_label: 'approve',
          position_hint_adjustment: 'unchanged',
          key_risk_comment: '1H 中周期逆势压力较重。',
          final_reasoning: '虽然 15m 回踩结构还在，但 1H 方向强冲突，暂不适合推送。',
          run_status: 'degraded',
        }),
        generateSignalCard: jest.fn(),
      },
      realtimePublisher: {
        publishSignalStatusChanged: publishSignalStatusChanged as never,
      },
    });

    await service.enqueueSignalPush('sig_btc_conflict_1');

    expect(signalSave).toHaveBeenCalledWith(
      expect.objectContaining({
        signal_status: 'invalidated',
        no_trade_reason: '1H 中周期方向与当前开仓方向强冲突，程序侧已拦截执行。',
      }),
    );
    expect(add).not.toHaveBeenCalled();
  });

  it('does not dedupe different setup types that share the same reason text', async () => {
    const add = jest.fn().mockResolvedValue(undefined);
    const create = jest.fn().mockImplementation((payload) => payload);
    const save = jest.fn().mockResolvedValue({
      id: '99',
    });
    const query = jest.fn().mockImplementation((_sql, params) => {
      expect(params).toEqual([
        'telegram',
        'signal_card',
        'pending',
        'retrying',
        'sent',
        'BTCUSDT',
        'breakout_confirm',
        'long',
        '84120.00000000',
        '84160.00000000',
        '83960.00000000',
        '84520.00000000',
        '84880.00000000',
      ]);
      return [];
    });

    const service = createService({
      signalRepository: {
        findOne: jest.fn().mockResolvedValue({
          signal_uuid: 'sig_btc_breakout_2',
          symbol: 'BTCUSDT',
          setup_type: 'breakout_confirm',
          direction: 'long',
          push_decision: true,
          final_score: '78.0000',
          signal_status: 'judged',
          do_reason: 'Aligned uptrend pullback',
          entry_zone_low: '84120.00000000',
          entry_zone_high: '84160.00000000',
          stop_loss: '83960.00000000',
          take_profit_1: '84520.00000000',
          take_profit_2: '84880.00000000',
          position_hint: 'light',
          rr_estimate: '1.8',
          risk_flags: [],
          context_4h: 'uptrend_strong',
          context_1h: 'uptrend_strong',
          alignment_status: 'mostly_aligned',
          environment_label: 'uptrend_strong',
        }),
      },
      alertRepository: {
        query: query as never,
        create: create as never,
        save: save as never,
      },
      signalEventRepository: {
        save: jest.fn(),
      },
      alertDispatchQueue: {
        add: add as never,
      },
      telegramClient: {
        isReady: () => true,
      },
      llmService: {
        generateSignalJudge: jest.fn(),
        generateSignalCard: jest.fn().mockResolvedValue({
          telegram_short_message: 'BTCUSDT breakout',
          web_detail_message: 'detail',
          risk_warning_text: 'risk',
          invalidation_explanation: 'invalid',
          run_status: 'degraded',
        }),
      },
      settingService: {
        isTelegramEnabled: jest.fn().mockResolvedValue(true),
      },
    });

    await service.enqueueSignalPush('sig_btc_breakout_2');

    expect(add).toHaveBeenCalledWith(
      'alert.dispatch',
      {
        alertId: '99',
      },
      undefined,
    );
  });

  it('dedupes repeated pushes for the same setup even when the reason text changes', async () => {
    const add = jest.fn().mockResolvedValue(undefined);
    const query = jest.fn().mockImplementation((_sql, params) => {
      expect(params).toEqual([
        'telegram',
        'signal_card',
        'pending',
        'retrying',
        'sent',
        'BTCUSDT',
        'trend_pullback',
        'long',
        '75360.76750000',
        '75509.44180000',
        '75221.38530000',
        '75992.63330000',
        '76550.16200000',
      ]);
      return [{ id: 'recent_alert' }];
    });

    const service = createService({
      signalRepository: {
        findOne: jest.fn().mockResolvedValue({
          signal_uuid: 'sig_btc_repeat_1',
          symbol: 'BTCUSDT',
          setup_type: 'trend_pullback',
          direction: 'long',
          push_decision: true,
          final_score: '87.4000',
          signal_status: 'judged',
          do_reason: '这次是新的 LLM 理由文案，但本质上还是同一笔信号。',
          entry_zone_low: '75360.76750000',
          entry_zone_high: '75509.44180000',
          stop_loss: '75221.38530000',
          take_profit_1: '75992.63330000',
          take_profit_2: '76550.16200000',
          position_hint: 'light',
          rr_estimate: '2.6100',
          risk_flags: [],
          context_4h: 'uptrend_strong',
          context_1h: 'uptrend_strong',
          alignment_status: 'mostly_aligned',
          environment_label: 'uptrend_strong',
        }),
      },
      alertRepository: {
        query: query as never,
      },
      signalEventRepository: {
        save: jest.fn(),
      },
      alertDispatchQueue: {
        add: add as never,
      },
      telegramClient: {
        isReady: () => true,
      },
      llmService: {
        generateSignalJudge: jest.fn(),
        generateSignalCard: jest.fn(),
      },
      settingService: {
        isTelegramEnabled: jest.fn().mockResolvedValue(true),
      },
    });

    await service.enqueueSignalPush('sig_btc_repeat_1');

    expect(add).not.toHaveBeenCalled();
  });

  it('suppresses concurrent enqueue attempts for the same signal fingerprint', async () => {
    let releaseDuplicateCheck!: () => void;
    const duplicateCheckStarted = new Promise<void>((resolve) => {
      releaseDuplicateCheck = resolve;
    });
    const duplicateCheck = jest.fn().mockImplementation(
      () =>
        new Promise<never[]>((resolve) => {
          duplicateCheckStarted.then(() => resolve([]));
        }),
    );
    const create = jest.fn().mockImplementation((payload) => payload);
    const save = jest.fn().mockResolvedValue({ id: '101' });
    const add = jest.fn().mockResolvedValue(undefined);
    const signal = {
      signal_uuid: 'sig_btc_concurrent_1',
      symbol: 'BTCUSDT',
      setup_type: 'trend_pullback',
      direction: 'long',
      push_decision: true,
      final_score: '87.4000',
      signal_status: 'judged',
      do_reason: '并发测试信号',
      entry_zone_low: '75360.76750000',
      entry_zone_high: '75509.44180000',
      stop_loss: '75221.38530000',
      take_profit_1: '75992.63330000',
      take_profit_2: '76550.16200000',
      position_hint: 'light',
      rr_estimate: '2.6100',
      risk_flags: [],
      context_4h: 'uptrend_strong',
      context_1h: 'uptrend_strong',
      alignment_status: 'mostly_aligned',
      environment_label: 'uptrend_strong',
    };
    const service = createService({
      signalRepository: {
        findOne: jest.fn().mockResolvedValue(signal),
      },
      alertRepository: {
        query: duplicateCheck as never,
        create: create as never,
        save: save as never,
      },
      signalEventRepository: {
        save: jest.fn(),
      },
      alertDispatchQueue: {
        add: add as never,
      },
      telegramClient: {
        isReady: () => true,
      },
      llmService: {
        generateSignalJudge: jest.fn(),
        generateSignalCard: jest.fn().mockResolvedValue({
          telegram_short_message: 'BTCUSDT 并发测试信号',
          web_detail_message: 'detail',
          risk_warning_text: 'risk',
          invalidation_explanation: 'invalid',
          run_status: 'success',
        }),
      },
      settingService: {
        isTelegramEnabled: jest.fn().mockResolvedValue(true),
      },
    });

    const first = service.enqueueSignalPush('sig_btc_concurrent_1');
    const second = service.enqueueSignalPush('sig_btc_concurrent_1');

    await new Promise<void>((resolve) => {
      setImmediate(resolve);
    });
    expect(duplicateCheck).toHaveBeenCalledTimes(1);

    releaseDuplicateCheck();
    await expect(Promise.all([first, second])).resolves.toEqual([true, false]);
    expect(save).toHaveBeenCalledTimes(1);
    expect(add).toHaveBeenCalledTimes(1);
  });

  it('marks alert as sent and advances the signal lifecycle after successful delivery', async () => {
    const sendSignalAlert = jest.fn().mockResolvedValue(undefined);
    const alertSave = jest.fn().mockResolvedValue(undefined);
    const signalSave = jest.fn().mockResolvedValue(undefined);
    const eventSave = jest.fn().mockResolvedValue(undefined);
    const publishSignalStatusChanged = jest.fn().mockResolvedValue(undefined);

    const service = createService({
      alertRepository: {
        findOne: jest.fn().mockResolvedValue({
          id: '42',
          signal_uuid: 'sig_btc_1',
          delivery_status: 'pending',
          retry_count: 0,
          max_retries: 3,
          content_text: 'test message',
        }),
        save: alertSave as never,
      },
      signalRepository: {
        findOne: jest.fn().mockResolvedValue({
          signal_uuid: 'sig_btc_1',
          symbol: 'BTCUSDT',
          signal_status: 'scored',
        }),
        save: signalSave as never,
      },
      signalEventRepository: {
        create: jest.fn().mockImplementation((payload) => payload),
        save: eventSave as never,
      },
      alertDispatchQueue: {
        add: jest.fn(),
      },
      telegramClient: {
        isReady: () => true,
        sendSignalAlert: sendSignalAlert as never,
      },
      llmService: {
        generateSignalJudge: jest.fn(),
        generateSignalCard: jest.fn(),
      },
      realtimePublisher: {
        publishSignalStatusChanged: publishSignalStatusChanged as never,
      },
      settingService: {
        isTelegramEnabled: jest.fn().mockResolvedValue(true),
      },
    });

    await service.processDispatchJob({
      alertId: '42',
    });

    expect(sendSignalAlert).toHaveBeenCalledWith('test message');
    expect(alertSave).toHaveBeenCalled();
    expect(signalSave).toHaveBeenCalledWith(
      expect.objectContaining({
        signal_status: 'watching',
      }),
    );
    expect(eventSave).toHaveBeenCalledTimes(2);
    expect(publishSignalStatusChanged).toHaveBeenCalledWith(
      expect.objectContaining({
        signal_uuid: 'sig_btc_1',
        to_status: 'pushed',
      }),
    );
    expect(publishSignalStatusChanged).toHaveBeenCalledWith(
      expect.objectContaining({
        signal_uuid: 'sig_btc_1',
        from_status: 'pushed',
        to_status: 'watching',
      }),
    );
  });

  it('schedules the first retry after five seconds when delivery fails', async () => {
    const add = jest.fn().mockResolvedValue(undefined);
    const alertSave = jest.fn().mockResolvedValue(undefined);

    const service = createService({
      alertRepository: {
        findOne: jest.fn().mockResolvedValue({
          id: '42',
          signal_uuid: 'sig_btc_1',
          delivery_status: 'pending',
          retry_count: 0,
          max_retries: 3,
          content_text: 'test message',
        }),
        save: alertSave as never,
      },
      signalRepository: {
        findOne: jest.fn().mockResolvedValue({
          signal_uuid: 'sig_btc_1',
          symbol: 'BTCUSDT',
          signal_status: 'scored',
        }),
      },
      signalEventRepository: {
        create: jest.fn().mockImplementation((payload) => payload),
        save: jest.fn(),
      },
      alertDispatchQueue: {
        add: add as never,
      },
      telegramClient: {
        isReady: () => true,
        sendSignalAlert: jest.fn().mockRejectedValue(new Error('telegram down')) as never,
      },
      llmService: {
        generateSignalJudge: jest.fn(),
        generateSignalCard: jest.fn(),
      },
      settingService: {
        isTelegramEnabled: jest.fn().mockResolvedValue(true),
      },
    });

    await service.processDispatchJob({
      alertId: '42',
    });

    expect(alertSave).toHaveBeenCalledWith(
      expect.objectContaining({
        delivery_status: 'retrying',
        retry_count: 1,
      }),
    );
    expect(add).toHaveBeenCalledWith(
      'alert.dispatch',
      {
        alertId: '42',
      },
      {
        delay: 5_000,
      },
    );
  });

  it('skips push enqueue when telegram is disabled by settings', async () => {
    const add = jest.fn().mockResolvedValue(undefined);
    const service = createService({
      signalRepository: {
        findOne: jest.fn(),
      },
      alertRepository: {
        query: jest.fn(),
      },
      signalEventRepository: {
        save: jest.fn(),
      },
      alertDispatchQueue: {
        add: add as never,
      },
      telegramClient: {
        isReady: () => true,
      },
      llmService: {
        generateSignalJudge: jest.fn(),
        generateSignalCard: jest.fn(),
      },
      settingService: {
        isTelegramEnabled: jest.fn().mockResolvedValue(false),
      },
    });

    await service.enqueueSignalPush('sig_btc_1');

    expect(add).not.toHaveBeenCalled();
  });

  it('invalidates a scored signal when the llm judge rejects it', async () => {
    const add = jest.fn().mockResolvedValue(undefined);
    const signalSave = jest.fn().mockResolvedValue(undefined);
    const eventSave = jest.fn().mockResolvedValue(undefined);
    const publishSignalStatusChanged = jest.fn().mockResolvedValue(undefined);

    const service = createService({
      signalRepository: {
        findOne: jest.fn().mockResolvedValue({
          signal_uuid: 'sig_btc_2',
          symbol: 'BTCUSDT',
          setup_type: 'trend_pullback',
          direction: 'long',
          rule_score: '76.0000',
          final_score: '76.0000',
          signal_status: 'scored',
          do_reason: '原始规则理由',
          position_hint: 'medium',
          score_breakdown: {},
          context_4h: 'uptrend_strong',
          context_1h: 'uptrend_strong',
          context_15m: 'pullback_in_uptrend',
          context_5m: 'trigger_pending',
          rr_estimate: '1.8',
          entry_zone_low: '84200.00000000',
          entry_zone_high: '84300.00000000',
          stop_loss: '83980.00000000',
          take_profit_1: '84850.00000000',
          take_profit_2: '85320.00000000',
        }),
        save: signalSave as never,
      },
      alertRepository: {
        query: jest.fn().mockResolvedValue([]),
      },
      signalEventRepository: {
        create: jest.fn().mockImplementation((payload) => payload),
        save: eventSave as never,
      },
      alertDispatchQueue: {
        add: add as never,
      },
      telegramClient: {
        isReady: () => true,
      },
      llmService: {
        generateSignalJudge: jest.fn().mockResolvedValue({
          llm_score: 42,
          judge_label: 'reject',
          position_hint_adjustment: 'light',
          key_risk_comment: '高周期背景与当前方向存在明显冲突，风险过高。',
          final_reasoning: '高周期背景不支持当前方向，这个信号不建议继续跟踪。',
          run_status: 'success',
        }),
        generateNoTradeExplain: jest.fn().mockResolvedValue({
          no_trade_reason: 'BTCUSDT 当前不建议做多，因为 4H 与 1H 背景仍偏空，短线逆势风险过高。',
          next_observation: '等待 15m 重新站稳关键阻力上方后再观察。',
          run_status: 'success',
        }),
        generateSignalCard: jest.fn(),
      },
      realtimePublisher: {
        publishSignalStatusChanged: publishSignalStatusChanged as never,
      },
    });

    await service.enqueueSignalPush('sig_btc_2');

    expect(signalSave).toHaveBeenCalledWith(
      expect.objectContaining({
        signal_status: 'judged',
      }),
    );
    expect(signalSave).toHaveBeenCalledWith(
      expect.objectContaining({
        signal_status: 'invalidated',
        push_decision: false,
        no_trade_reason:
          'BTCUSDT 当前不建议做多，因为 4H 与 1H 背景仍偏空，短线逆势风险过高。',
      }),
    );
    expect(eventSave).toHaveBeenCalledTimes(2);
    expect(publishSignalStatusChanged).toHaveBeenCalledWith(
      expect.objectContaining({
        signal_uuid: 'sig_btc_2',
        from_status: 'scored',
        to_status: 'judged',
      }),
    );
    expect(publishSignalStatusChanged).toHaveBeenCalledWith(
      expect.objectContaining({
        signal_uuid: 'sig_btc_2',
        from_status: 'judged',
        to_status: 'invalidated',
      }),
    );
    expect(add).not.toHaveBeenCalled();
  });

  it('invalidates a judged signal when program-side risk guard blocks push', async () => {
    const add = jest.fn().mockResolvedValue(undefined);
    const signalSave = jest.fn().mockResolvedValue(undefined);
    const eventSave = jest.fn().mockResolvedValue(undefined);
    const publishSignalStatusChanged = jest.fn().mockResolvedValue(undefined);

    const service = createService({
      signalRepository: {
        findOne: jest.fn().mockResolvedValue({
          signal_uuid: 'sig_btc_3',
          symbol: 'BTCUSDT',
          setup_type: 'trend_pullback',
          direction: 'long',
          rule_score: '78.0000',
          final_score: '78.0000',
          signal_status: 'scored',
          do_reason: '原始规则理由',
          position_hint: 'medium',
          score_breakdown: {},
          context_4h: 'downtrend_strong',
          context_1h: 'uptrend_strong',
          context_15m: 'pullback_in_uptrend',
          context_5m: 'trigger_pending',
          rr_estimate: '1.8',
          entry_zone_low: '84200.00000000',
          entry_zone_high: '84300.00000000',
          stop_loss: '83980.00000000',
          take_profit_1: '84850.00000000',
          take_profit_2: '85320.00000000',
          environment_label: 'uptrend_strong',
          risk_flags: ['trend_intact'],
          expires_at: null,
        }),
        save: signalSave as never,
      },
      alertRepository: {
        query: jest.fn().mockResolvedValue([]),
      },
      signalEventRepository: {
        create: jest.fn().mockImplementation((payload) => payload),
        save: eventSave as never,
      },
      alertDispatchQueue: {
        add: add as never,
      },
      telegramClient: {
        isReady: () => true,
      },
      llmService: {
        generateSignalJudge: jest.fn().mockResolvedValue({
          llm_score: 70,
          judge_label: 'approve',
          position_hint_adjustment: 'unchanged',
          key_risk_comment: '方向结构尚可，但仍需观察高周期背景。',
          final_reasoning: '当前可继续跟踪，但需要结合程序风控进一步确认。',
          run_status: 'success',
        }),
        generateSignalCard: jest.fn(),
      },
      realtimePublisher: {
        publishSignalStatusChanged: publishSignalStatusChanged as never,
      },
    });

    await service.enqueueSignalPush('sig_btc_3');

    expect(signalSave).toHaveBeenCalledWith(
      expect.objectContaining({
        signal_status: 'invalidated',
        push_decision: false,
        no_trade_reason: '4H 大周期方向与当前开仓方向强冲突，程序侧已拦截执行。',
      }),
    );
    expect(eventSave).toHaveBeenCalledWith(
      expect.objectContaining({
        event_type: 'signal_invalidated',
        from_status: 'judged',
        to_status: 'invalidated',
      }),
    );
    expect(add).not.toHaveBeenCalled();
  });

  it('sweeps only non-expired scored/judged signals and reports checked vs queued counts', async () => {
    const signalQuery = jest.fn().mockResolvedValue([
      { signal_uuid: 'sig_pending_1' },
      { signal_uuid: 'sig_pending_2' },
    ]);
    const service = createService({
      signalRepository: {
        query: signalQuery as never,
      },
      alertRepository: {
        query: jest.fn(),
      },
      signalEventRepository: {
        save: jest.fn(),
      },
      alertDispatchQueue: {
        add: jest.fn(),
      },
      telegramClient: {
        isReady: () => true,
      },
      llmService: {
        generateSignalJudge: jest.fn(),
        generateSignalCard: jest.fn(),
      },
      settingService: {
        isTelegramEnabled: jest.fn().mockResolvedValue(true),
      },
    });
    const enqueueSpy = jest
      .spyOn(service, 'enqueueSignalPush')
      .mockResolvedValueOnce(true)
      .mockResolvedValueOnce(false);

    const summary = await service.enqueuePendingSignalPushes(10);

    expect(signalQuery.mock.calls[0][0]).toContain('signal.expires_at IS NULL OR signal.expires_at > NOW()');
    expect(enqueueSpy).toHaveBeenCalledTimes(2);
    expect(enqueueSpy).toHaveBeenNthCalledWith(1, 'sig_pending_1');
    expect(enqueueSpy).toHaveBeenNthCalledWith(2, 'sig_pending_2');
    expect(summary).toEqual({
      checked: 2,
      queued: 1,
    });
  });
});
