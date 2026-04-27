import { ConfigService } from '@nestjs/config';

import { LlmService } from '../src/modules/llm/llm.service';
import { SettingService } from '../src/modules/setting/setting.service';

describe('LlmService', () => {
  const summaryInput = {
    symbol: 'BTCUSDT',
    latest_price: '84320.00000000',
    environment_label: 'uptrend_weak',
    context_4h: 'uptrend_strong',
    context_1h: 'uptrend_strong',
    context_15m: 'uptrend_strong',
    context_5m: 'trigger_pending',
    alignment_status: 'mostly_aligned',
    risk_level: 'low',
    trade_permission: true,
    key_levels: {
      support: ['84200.00000000', '84120.00000000'],
      resistance: ['84850.00000000', '85020.00000000'],
    },
  };

  function createService(config: Record<string, string | boolean | number> = {}) {
    const llmRunRepository = {
      create: jest.fn((payload: object) => payload),
      save: jest.fn(async (payload: object) => payload),
      findOne: jest.fn().mockResolvedValue(null),
    };
    const settingService = {
      isLlmEnabled: jest.fn().mockResolvedValue(true),
      getPrimaryModelName: jest.fn().mockResolvedValue(''),
      getBackupModelName: jest.fn().mockResolvedValue(''),
    };
    const service = new LlmService(
      new ConfigService(config),
      llmRunRepository as never,
      settingService as unknown as SettingService,
    );

    return {
      service,
      llmRunRepository,
      settingService,
    };
  }

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('falls back to template summary when no provider key is configured', async () => {
    const { service, llmRunRepository } = createService();

    const result = await service.generateMarketSummary(summaryInput);

    expect(result.summary.summary_short).toContain('BTCUSDT');
    expect(result.run_status).toBe('degraded');
    expect(llmRunRepository.save).toHaveBeenCalledWith(
      expect.objectContaining({
        task_type: 'market_summary',
        status: 'degraded',
        model_name: 'template_fallback',
      }),
    );
  });

  it('prefers dashscope as the primary provider when dasyhscope env is configured', async () => {
    const { service, llmRunRepository } = createService({
      DASHSCOPE_API_KEY: 'dashscope-key',
      DASHSCOPE_BASE_URL: 'https://dashscope.example/compatible-mode/v1',
      DASHSCOPE_MODEL_SMALL: 'qwen-plus',
      LLM_BACKUP_API_KEY: 'backup-key',
      LLM_BACKUP_API_BASE_URL: 'https://backup.example/v1',
      LLM_BACKUP_MODEL_SMALL: 'backup-small',
    });
    const fetchMock = jest
      .spyOn(global, 'fetch')
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          usage: {
            prompt_tokens: 88,
            completion_tokens: 32,
          },
          choices: [
            {
              message: {
                content: JSON.stringify({
                  summary_short: 'BTCUSDT 延续偏强结构。',
                  summary_long: '4H 和 1H 仍偏多，15m 维持顺势整理，5m 等待下一次触发确认。',
                  strategy_hint: '继续等待顺势确认后的做多延续机会。',
                  risk_note: '若再次跌回近端支撑簇下方，结构会明显转弱。',
                  tradable_summary: '可交易',
                }),
              },
            },
          ],
        }),
      } as Response);

    const result = await service.generateMarketSummary(summaryInput);

    expect(fetchMock).toHaveBeenCalledWith(
      'https://dashscope.example/compatible-mode/v1/chat/completions',
      expect.objectContaining({
        headers: expect.objectContaining({
          Authorization: 'Bearer dashscope-key',
        }),
        body: expect.stringContaining('"model":"qwen-plus"'),
      }),
    );
    expect(result.run_status).toBe('success');
    expect(llmRunRepository.save).toHaveBeenCalledWith(
      expect.objectContaining({
        model_name: 'qwen-plus',
        status: 'success',
      }),
    );
  });

  it('uses saved settings models before falling back to env model names', async () => {
    const { service, llmRunRepository, settingService } = createService({
      DASHSCOPE_API_KEY: 'dashscope-key',
      DASHSCOPE_BASE_URL: 'https://dashscope.example/compatible-mode/v1',
      DASHSCOPE_MODEL_SMALL: 'qwen-plus',
      LLM_BACKUP_API_KEY: 'backup-key',
      LLM_BACKUP_API_BASE_URL: 'https://backup.example/v1',
      LLM_BACKUP_MODEL_SMALL: 'backup-small',
    });
    settingService.getPrimaryModelName.mockResolvedValue('qwen-max');
    settingService.getBackupModelName.mockResolvedValue('qwen-plus');
    const fetchMock = jest
      .spyOn(global, 'fetch')
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          usage: {
            prompt_tokens: 42,
            completion_tokens: 18,
          },
          choices: [
            {
              message: {
                content: JSON.stringify({
                  summary_short: 'BTCUSDT 保持偏强。',
                  summary_long: '多周期共振仍然存在。',
                  strategy_hint: '优先关注顺势机会。',
                  risk_note: '若跌回关键支撑下方则需要重新评估。',
                  tradable_summary: '可交易',
                }),
              },
            },
          ],
        }),
      } as Response);

    await service.generateMarketSummary(summaryInput);

    expect(fetchMock).toHaveBeenCalledWith(
      'https://dashscope.example/compatible-mode/v1/chat/completions',
      expect.objectContaining({
        body: expect.stringContaining('"model":"qwen-max"'),
      }),
    );
    expect(llmRunRepository.save).toHaveBeenCalledWith(
      expect.objectContaining({
        model_name: 'qwen-max',
      }),
    );
  });

  it('uses backup provider when primary fails', async () => {
    const { service, llmRunRepository } = createService({
      LLM_API_KEY: 'primary-key',
      LLM_API_BASE_URL: 'https://primary.example/v1',
      LLM_MODEL_SMALL: 'primary-small',
      LLM_BACKUP_API_KEY: 'backup-key',
      LLM_BACKUP_API_BASE_URL: 'https://backup.example/v1',
      LLM_BACKUP_MODEL_SMALL: 'backup-small',
    });
    const fetchMock = jest
      .spyOn(global, 'fetch')
      .mockRejectedValueOnce(new Error('primary failed'))
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          usage: {
            prompt_tokens: 100,
            completion_tokens: 40,
          },
          choices: [
            {
              message: {
                content: JSON.stringify({
                  summary_short: 'BTC maintains a constructive breakout posture.',
                  summary_long:
                    '4H and 1H stay supportive while 15m remains in continuation mode and 5m is still waiting for cleaner confirmation.',
                  strategy_hint:
                    'Prefer patient continuation entries after the next small pullback confirms.',
                  risk_note: 'A loss of the nearby support cluster would weaken the continuation case.',
                  tradable_summary: 'Tradable with confirmation.',
                }),
              },
            },
          ],
        }),
      } as Response);

    const result = await service.generateMarketSummary(summaryInput);

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(result.summary.summary_short).toContain('constructive breakout posture');
    expect(result.run_status).toBe('fallback');
    expect(llmRunRepository.save).toHaveBeenCalledWith(
      expect.objectContaining({
        status: 'fallback',
        model_name: 'backup-small',
      }),
    );
  });

  it('opens the circuit after three consecutive failures', async () => {
    const { service } = createService({
      LLM_API_KEY: 'primary-key',
      LLM_API_BASE_URL: 'https://primary.example/v1',
      LLM_MODEL_SMALL: 'primary-small',
      LLM_BACKUP_API_KEY: 'backup-key',
      LLM_BACKUP_API_BASE_URL: 'https://backup.example/v1',
      LLM_BACKUP_MODEL_SMALL: 'backup-small',
    });
    const fetchMock = jest
      .spyOn(global, 'fetch')
      .mockRejectedValue(new Error('provider failed'));

    await service.generateMarketSummary(summaryInput);
    await service.generateMarketSummary(summaryInput);
    await service.generateMarketSummary(summaryInput);
    const status = await service.getStatusSnapshot();
    const degraded = await service.generateMarketSummary(summaryInput);

    expect(status.status).toBe('degraded');
    expect(status.detail).toContain('熔断');
    expect(degraded.run_status).toBe('degraded');
    expect(fetchMock).toHaveBeenCalledTimes(6);
  });

  it('returns degraded fallbacks immediately when llm is disabled by settings', async () => {
    const { service, llmRunRepository, settingService } = createService({
      LLM_API_KEY: 'primary-key',
    });
    settingService.isLlmEnabled.mockResolvedValue(false);

    const result = await service.generateSignalJudge({
      signal_uuid: 'sig_btc_disabled',
      symbol: 'BTCUSDT',
      setup_type: 'trend_pullback',
      direction: 'long',
      rule_score: 71,
      score_breakdown: {},
      context_4h: 'uptrend_strong',
      context_1h: 'uptrend_strong',
      context_15m: 'pullback_in_uptrend',
      context_5m: 'trigger_pending',
      risk_flags: [],
      entry_zone: ['84200.00000000', '84300.00000000'],
      stop_loss: '83980.00000000',
      tp1: '84850.00000000',
      tp2: '85320.00000000',
      rr_estimate: 1.8,
    });

    expect(result.run_status).toBe('degraded');
    expect(llmRunRepository.save).toHaveBeenCalledWith(
      expect.objectContaining({
        task_type: 'signal_judge',
        model_name: 'llm_disabled',
      }),
    );
  });

  it('returns a conservative fallback judgement when no provider is configured', async () => {
    const { service, llmRunRepository } = createService();

    const result = await service.generateSignalJudge({
      signal_uuid: 'sig_btc_1',
      symbol: 'BTCUSDT',
      setup_type: 'trend_pullback',
      direction: 'long',
      rule_score: 78,
      score_breakdown: {},
      context_4h: 'uptrend_strong',
      context_1h: 'uptrend_strong',
      context_15m: 'pullback_in_uptrend',
      context_5m: 'trigger_pending',
      risk_flags: ['resistance_nearby'],
      entry_zone: ['84200.00000000', '84300.00000000'],
      stop_loss: '83980.00000000',
      tp1: '84850.00000000',
      tp2: '85320.00000000',
      rr_estimate: 1.9,
    });

    expect(result.judge_label).toBe('cautious');
    expect(result.position_hint_adjustment).toBe('light');
    expect(result.run_status).toBe('degraded');
    expect(llmRunRepository.save).toHaveBeenCalledWith(
      expect.objectContaining({
        task_type: 'signal_judge',
        related_entity_type: 'signal',
        related_entity_id: 'sig_btc_1',
      }),
    );
  });

  it('normalizes localized signal judge enums from the provider', async () => {
    const { service } = createService({
      LLM_API_KEY: 'primary-key',
      LLM_API_BASE_URL: 'https://primary.example/v1',
      LLM_MODEL_STRONG: 'primary-strong',
    });
    jest.spyOn(global, 'fetch').mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        usage: {
          prompt_tokens: 70,
          completion_tokens: 26,
        },
        choices: [
          {
            message: {
              content: JSON.stringify({
                llm_score: 75,
                judge_label: '谨慎',
                position_hint_adjustment: '轻仓',
                key_risk_comment: '上方空间一般，建议先轻仓观察，等待下一次延续确认。',
                final_reasoning: '多周期方向仍一致，但短线空间一般，先轻仓参与更稳妥。',
              }),
            },
          },
        ],
      }),
    } as Response);

    const result = await service.generateSignalJudge({
      signal_uuid: 'sig_btc_localized_1',
      symbol: 'BTCUSDT',
      setup_type: 'trend_pullback',
      direction: 'long',
      rule_score: 83,
      score_breakdown: {},
      context_4h: 'uptrend_strong',
      context_1h: 'uptrend_strong',
      context_15m: 'pullback_in_uptrend',
      context_5m: 'trigger_confirmed',
      risk_flags: [],
      entry_zone: ['84200.00000000', '84300.00000000'],
      stop_loss: '83980.00000000',
      tp1: '84850.00000000',
      tp2: '85320.00000000',
      rr_estimate: 1.8,
    });

    expect(result.judge_label).toBe('cautious');
    expect(result.position_hint_adjustment).toBe('light');
    expect(result.run_status).toBe('success');
  });

  it('returns a fallback signal card when no provider is configured', async () => {
    const { service, llmRunRepository } = createService();

    const result = await service.generateSignalCard({
      signal_uuid: 'sig_btc_1',
      symbol: 'BTCUSDT',
      setup_type: 'trend_pullback',
      direction: 'long',
      final_score: 74,
      position_hint: 'light',
      entry_zone: ['84200.00000000', '84300.00000000'],
      stop_loss: '83980.00000000',
      tp1: '84850.00000000',
      tp2: '85320.00000000',
      do_reason: '趋势保持一致，等待回踩确认后切入。',
      no_trade_reason: null,
      risk_flags: ['resistance_nearby'],
      environment_label: 'uptrend_weak',
    });

    expect(result.telegram_short_message).toContain('BTCUSDT');
    expect(result.telegram_short_message).toContain('趋势回踩确认');
    expect(result.telegram_short_message).toContain('理由: 趋势保持一致，等待回踩确认后切入。');
    expect(result.run_status).toBe('degraded');
    expect(llmRunRepository.save).toHaveBeenCalledWith(
      expect.objectContaining({
        task_type: 'signal_card',
        related_entity_type: 'signal',
        related_entity_id: 'sig_btc_1',
      }),
    );
  });

  it('appends a reason line to provider signal cards when the model omits it', async () => {
    const { service } = createService({
      LLM_API_KEY: 'primary-key',
      LLM_API_BASE_URL: 'https://primary.example/v1',
      LLM_MODEL_SMALL: 'primary-small',
    });
    jest.spyOn(global, 'fetch').mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        usage: {
          prompt_tokens: 65,
          completion_tokens: 24,
        },
        choices: [
          {
            message: {
              content: JSON.stringify({
                telegram_short_message:
                  '[BTCUSDT 多单信号]\n方向: long\n入场区间: 84200 - 84300\n止损: 83980\n仓位建议: light',
                web_detail_message: '详细说明',
                risk_warning_text: '风险提示',
                invalidation_explanation: '失效条件',
              }),
            },
          },
        ],
      }),
    } as Response);

    const result = await service.generateSignalCard({
      signal_uuid: 'sig_btc_provider_1',
      symbol: 'BTCUSDT',
      setup_type: 'trend_pullback',
      direction: 'long',
      final_score: 78,
      position_hint: 'light',
      entry_zone: ['84200.00000000', '84300.00000000'],
      stop_loss: '83980.00000000',
      tp1: '84850.00000000',
      tp2: '85320.00000000',
      do_reason: '趋势保持一致，等待回踩确认后切入。',
      no_trade_reason: null,
      risk_flags: [],
      environment_label: 'uptrend_weak',
    });

    expect(result.telegram_short_message).toContain('方向: 做多');
    expect(result.telegram_short_message).not.toContain('方向: long');
    expect(result.telegram_short_message).toContain('仓位建议: 轻仓');
    expect(result.telegram_short_message).not.toContain('仓位建议: light');
    expect(result.telegram_short_message).toContain('理由: 趋势保持一致，等待回踩确认后切入。');
    expect(result.run_status).toBe('success');
  });

  it('accepts qwen-style fenced json responses with multiline string fields', async () => {
    const { service } = createService({
      DASHSCOPE_API_KEY: 'dashscope-key',
      DASHSCOPE_BASE_URL: 'https://dashscope.example/compatible-mode/v1',
      DASHSCOPE_MODEL_SMALL: 'qwen3.5-122b-a10b',
    });
    jest.spyOn(global, 'fetch').mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        usage: {
          prompt_tokens: 65,
          completion_tokens: 24,
        },
        choices: [
          {
            message: {
              content:
                '```json\n' +
                '{\n' +
                '  "telegram_short_message":"📊 BTCUSDT 交易信号\n方向: long\n入场区间: 84200 - 84300",\n' +
                '  "web_detail_message":"详细说明：\n多周期方向仍一致，回踩后更适合等确认。",\n' +
                '  "risk_warning_text":"风险提示：当前波动率偏低。",\n' +
                '  "invalidation_explanation":"若跌破止损位则当前逻辑失效。"\n' +
                '}\n' +
                '```',
            },
          },
        ],
      }),
    } as Response);

    const result = await service.generateSignalCard({
      signal_uuid: 'sig_btc_qwen_1',
      symbol: 'BTCUSDT',
      setup_type: 'trend_pullback',
      direction: 'long',
      final_score: 78,
      position_hint: 'light',
      entry_zone: ['84200.00000000', '84300.00000000'],
      stop_loss: '83980.00000000',
      tp1: '84850.00000000',
      tp2: '85320.00000000',
      do_reason: '趋势保持一致，等待回踩确认后切入。',
      no_trade_reason: null,
      risk_flags: [],
      environment_label: 'uptrend_weak',
    });

    expect(result.telegram_short_message).toContain('方向: 做多');
    expect(result.telegram_short_message).toContain('入场区间: 84200 - 84300');
    expect(result.web_detail_message).toContain('多周期方向仍一致');
    expect(result.run_status).toBe('success');
  });

  it('preserves curly quotes that appear inside valid json string values', async () => {
    const { service } = createService({
      DASHSCOPE_API_KEY: 'dashscope-key',
      DASHSCOPE_BASE_URL: 'https://dashscope.example/compatible-mode/v1',
      DASHSCOPE_MODEL_SMALL: 'qwen3.5-122b-a10b',
    });
    jest.spyOn(global, 'fetch').mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        usage: {
          prompt_tokens: 72,
          completion_tokens: 28,
        },
        choices: [
          {
            message: {
              content: JSON.stringify({
                summary_short: 'BTCUSDT 维持偏强整理。',
                summary_long:
                  '4H 与 1H 保持多头框架，但短线需要继续确认是否出现“假突破”后回落。',
                strategy_hint: '优先等待确认，不追高。',
                risk_note: '注意“假突破”与快速反向扫损风险。',
                tradable_summary: '可交易，但要保守。',
              }),
            },
          },
        ],
      }),
    } as Response);

    const result = await service.generateMarketSummary(summaryInput);

    expect(result.summary.risk_note).toContain('“假突破”');
    expect(result.run_status).toBe('success');
  });

  it('returns a fallback no-trade explanation when no provider is configured', async () => {
    const { service, llmRunRepository } = createService();

    const result = await service.generateNoTradeExplain({
      signal_uuid: 'sig_btc_2',
      symbol: 'BTCUSDT',
      setup_type: 'trend_pullback',
      direction: 'long',
      environment_label: 'conflict_zone',
      alignment_status: 'strongly_conflicted',
      risk_level: 'high',
      rule_score: 76,
      llm_score: 42,
      final_score: 62,
      key_risk_comment: '高周期方向和当前信号明显冲突。',
      context_4h: 'downtrend_strong',
      context_1h: 'downtrend_weak',
      context_15m: 'pullback_in_uptrend',
      context_5m: 'trigger_pending',
      risk_flags: ['htf_conflict', 'rr_tight'],
      entry_zone: ['84200.00000000', '84300.00000000'],
      stop_loss: '83980.00000000',
      tp1: '84850.00000000',
      tp2: '85320.00000000',
    });

    expect(result.no_trade_reason).toContain('BTCUSDT');
    expect(result.next_observation).toContain('等待');
    expect(result.run_status).toBe('degraded');
    expect(llmRunRepository.save).toHaveBeenCalledWith(
      expect.objectContaining({
        task_type: 'no_trade_explain',
        related_entity_type: 'signal',
        related_entity_id: 'sig_btc_2',
      }),
    );
  });

  it('returns a fallback trade review when no provider is configured', async () => {
    const { service, llmRunRepository } = createService();

    const result = await service.generateTradeReview({
      trade_uuid: 'trade_001',
      symbol: 'BTCUSDT',
      setup_type: 'trend_pullback',
      direction: 'long',
      signal_context: {
        context_4h: 'uptrend_strong',
        context_1h: 'uptrend_strong',
      },
      entry_price: '84310.00000000',
      exit_price: '84860.00000000',
      stop_loss: '83980.00000000',
      tp1: '84850.00000000',
      pnl_percent: '0.6500',
      rr_realized: '1.9000',
      followed_plan: true,
      execution_notes: '按计划进场',
      result_label: 'tp_hit',
    });

    expect(result.review_summary).toContain('BTCUSDT');
    expect(result.tags).toContain('trend_pullback');
    expect(result.run_status).toBe('degraded');
    expect(llmRunRepository.save).toHaveBeenCalledWith(
      expect.objectContaining({
        task_type: 'trade_review',
        related_entity_type: 'trade',
        related_entity_id: 'trade_001',
      }),
    );
  });

  it('formats chat fallback snapshot times into local display text', async () => {
    const { service } = createService();

    const result = await service.chatWithTools({
      messages: [{ role: 'user', content: 'BTC 现在什么情况？' }],
      defaultSymbol: 'BTCUSDT',
      tools: [
        {
          name: 'get_market_overview',
          description: 'overview',
          parameters: {},
        },
      ],
      toolRunner: async (toolCalls) => [
        {
          toolCallId: toolCalls[0].id,
          toolName: 'get_market_overview',
          args: { symbol: 'BTCUSDT' },
          success: true,
          snapshot_time: '2026-04-13T00:35:00.000Z',
          result: {
            symbol: 'BTCUSDT',
            snapshot_time: '2026-04-13T00:35:00.000Z',
            environment_label: 'conflict_zone',
            risk_level: 'medium',
            trade_permission: false,
            latest_price: '71004.30',
            support_zones: ['70362.05', '70554.35'],
            resistance_zones: ['71280.00', '71540.00'],
            active_signal_count: 2,
            high_priority_signal_count: 0,
          },
        },
      ],
    });

    expect(result.message.content).toContain('数据时间：2026/4/13 08:35:00');
    expect(result.message.content).not.toContain('2026-04-13T00:35:00.000Z');
  });
});
