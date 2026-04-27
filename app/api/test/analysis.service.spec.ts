import { AnalysisService } from '../src/modules/analysis/analysis.service';
import { EnvironmentSnapshotEntity } from '../src/modules/analysis/entities/environment-snapshot.entity';
import { IndicatorSnapshotEntity } from '../src/modules/analysis/entities/indicator-snapshot.entity';
import { StructureSnapshotEntity } from '../src/modules/analysis/entities/structure-snapshot.entity';
import { MarketCandleEntity } from '../src/modules/market/market-candle.entity';
import { AlertEntity } from '../src/modules/alert/alert.entity';
import { SignalCandidateEntity } from '../src/modules/signal/signal-candidate.entity';
import { SymbolEntity } from '../src/modules/symbol/symbol.entity';

describe('AnalysisService', () => {
  function createService(options?: {
    indicatorRepository?: { findOne?: jest.Mock };
    structureRepository?: { findOne?: jest.Mock };
    environmentRepository?: { findOne?: jest.Mock };
    marketCandleRepository?: { findOne?: jest.Mock; find?: jest.Mock };
    alertRepository?: { find?: jest.Mock };
    signalRepository?: { find?: jest.Mock; count?: jest.Mock };
    symbolRepository?: { find?: jest.Mock; findOne?: jest.Mock };
    analysisClient?: { getHealth?: jest.Mock };
    llmService?: {
      generateMarketSummary?: jest.Mock;
      getStatusSnapshot?: jest.Mock;
    };
  }): AnalysisService {
    return new AnalysisService(
      options?.indicatorRepository as never,
      options?.structureRepository as never,
      options?.environmentRepository as never,
      options?.marketCandleRepository as never,
      options?.alertRepository as never,
      options?.signalRepository as never,
      options?.symbolRepository as never,
      options?.analysisClient as never,
      options?.llmService as never,
    );
  }

  it('builds a latest market summary through the llm adapter', async () => {
    const service = createService({
      environmentRepository: {
        findOne: jest.fn().mockResolvedValue({
          symbol: 'BTCUSDT',
          environment_label: 'uptrend_strong',
          alignment_status: 'mostly_aligned',
          strategy_bias: 'long',
          trade_permission: true,
          no_trade_reason: null,
          risk_level: 'low',
          snapshot_time: new Date('2026-04-09T10:00:00.000Z'),
        } satisfies Partial<EnvironmentSnapshotEntity>),
      },
      structureRepository: {
        findOne: jest.fn().mockResolvedValue({
          symbol: 'BTCUSDT',
          timeframe: '15m',
          structure_label: 'pullback_in_uptrend',
          structure_health: 'healthy',
        } satisfies Partial<StructureSnapshotEntity>),
      },
      indicatorRepository: {
        findOne: jest.fn().mockResolvedValue({
          symbol: 'BTCUSDT',
          timeframe: '15m',
          trend_slope_score: '78.2000',
          volatility_score: '64.1000',
        } satisfies Partial<IndicatorSnapshotEntity>),
      },
      marketCandleRepository: {
        findOne: jest.fn(),
      },
      alertRepository: {
        find: jest.fn(),
      },
      analysisClient: {
        getHealth: jest.fn(),
      },
      llmService: {
        generateMarketSummary: jest.fn().mockResolvedValue({
          summary: {
            summary_short: 'BTCUSDT holds an orderly uptrend.',
            summary_long:
              '4H and 1H remain constructive, 15m is still aligned, and 5m has not yet confirmed the next trigger.',
            strategy_hint: 'Favor patient long continuation entries.',
            risk_note: 'A clean break below the nearby support cluster would weaken the setup.',
            tradable_summary: 'tradable',
          },
          run_status: 'success',
        }),
        getStatusSnapshot: jest.fn(),
      },
    });

    const result = await service.getLatestSummary({
      symbol: 'BTCUSDT',
    });

    expect(result.summary_short).toContain('orderly uptrend');
    expect(result.summary_long).toContain('4H and 1H remain constructive');
    expect(result.strategy_hint).toContain('long continuation');
    expect(result.tradable_summary).toBe('tradable');
  });

  it('reuses latest environment snapshots within the short cache window', async () => {
    const environmentFindOne = jest.fn().mockResolvedValue({
      symbol: 'BTCUSDT',
      environment_label: 'uptrend_strong',
      snapshot_time: new Date('2026-04-09T10:00:00.000Z'),
    } satisfies Partial<EnvironmentSnapshotEntity>);
    const service = createService({
      environmentRepository: {
        findOne: environmentFindOne,
      },
      structureRepository: {
        findOne: jest.fn(),
      },
      indicatorRepository: {
        findOne: jest.fn(),
      },
      marketCandleRepository: {
        findOne: jest.fn(),
      },
      alertRepository: {
        find: jest.fn(),
      },
      analysisClient: {
        getHealth: jest.fn(),
      },
      llmService: {
        generateMarketSummary: jest.fn(),
        getStatusSnapshot: jest.fn(),
      },
    });

    await service.getLatestEnvironment({ symbol: 'BTCUSDT' });
    await service.getLatestEnvironment({ symbol: 'BTCUSDT' });

    expect(environmentFindOne).toHaveBeenCalledTimes(1);
  });

  it('reuses latest structure snapshots within the short cache window', async () => {
    const structureFindOne = jest.fn().mockResolvedValue({
      symbol: 'BTCUSDT',
      timeframe: '15m',
      structure_label: 'pullback_in_uptrend',
    } satisfies Partial<StructureSnapshotEntity>);
    const service = createService({
      environmentRepository: {
        findOne: jest.fn(),
      },
      structureRepository: {
        findOne: structureFindOne,
      },
      indicatorRepository: {
        findOne: jest.fn(),
      },
      marketCandleRepository: {
        findOne: jest.fn(),
      },
      alertRepository: {
        find: jest.fn(),
      },
      analysisClient: {
        getHealth: jest.fn(),
      },
      llmService: {
        generateMarketSummary: jest.fn(),
        getStatusSnapshot: jest.fn(),
      },
    });

    await service.getLatestStructure({ symbol: 'BTCUSDT', timeframe: '15m' });
    await service.getLatestStructure({ symbol: 'BTCUSDT', timeframe: '15m' });

    expect(structureFindOne).toHaveBeenCalledTimes(1);
  });

  it('reuses latest indicator snapshots within the short cache window', async () => {
    const indicatorFindOne = jest.fn().mockResolvedValue({
      symbol: 'BTCUSDT',
      timeframe: '15m',
      trend_slope_score: '78.2000',
    } satisfies Partial<IndicatorSnapshotEntity>);
    const service = createService({
      environmentRepository: {
        findOne: jest.fn(),
      },
      structureRepository: {
        findOne: jest.fn(),
      },
      indicatorRepository: {
        findOne: indicatorFindOne,
      },
      marketCandleRepository: {
        findOne: jest.fn(),
      },
      alertRepository: {
        find: jest.fn(),
      },
      analysisClient: {
        getHealth: jest.fn(),
      },
      llmService: {
        generateMarketSummary: jest.fn(),
        getStatusSnapshot: jest.fn(),
      },
    });

    await service.getLatestIndicators({ symbol: 'BTCUSDT', timeframe: '15m' });
    await service.getLatestIndicators({ symbol: 'BTCUSDT', timeframe: '15m' });

    expect(indicatorFindOne).toHaveBeenCalledTimes(1);
  });

  it('maps dashboard status from candles, alerts, and analysis health', async () => {
    const service = createService({
      environmentRepository: {
        findOne: jest.fn(),
      },
      structureRepository: {
        findOne: jest.fn(),
      },
      indicatorRepository: {
        findOne: jest.fn(),
      },
      marketCandleRepository: {
        findOne: jest.fn().mockResolvedValue({
          candle_time: new Date(),
        } satisfies Partial<MarketCandleEntity>),
      },
      alertRepository: {
        find: jest.fn().mockResolvedValue([
          {
            delivery_status: 'retrying',
          } satisfies Partial<AlertEntity>,
        ]),
      },
      analysisClient: {
        getHealth: jest.fn().mockResolvedValue({
          service: 'analysis',
          stage: 'phase1_starter',
        }),
      },
      llmService: {
        generateMarketSummary: jest.fn(),
        getStatusSnapshot: jest.fn().mockReturnValue({
          status: 'normal',
          detail: 'Primary provider is healthy.',
          checked_at: '2026-04-09T10:00:00.000Z',
        }),
      },
    });

    const result = await service.getDashboardStatus();

    expect(result.data_source.status).toBe('normal');
    expect(result.analysis.status).toBe('normal');
    expect(result.llm.status).toBe('normal');
    expect(result.alert.status).toBe('retrying');
  });

  it('treats a newer successful Telegram delivery as recovered after an older failure', async () => {
    const service = createService({
      environmentRepository: {
        findOne: jest.fn(),
      },
      structureRepository: {
        findOne: jest.fn(),
      },
      indicatorRepository: {
        findOne: jest.fn(),
      },
      marketCandleRepository: {
        findOne: jest.fn().mockResolvedValue({
          candle_time: new Date(),
        } satisfies Partial<MarketCandleEntity>),
      },
      alertRepository: {
        find: jest.fn().mockResolvedValue([
          {
            delivery_status: 'sent',
            created_at: new Date('2026-04-14T09:25:25.811Z'),
          } satisfies Partial<AlertEntity>,
          {
            delivery_status: 'failed',
            created_at: new Date('2026-04-14T09:18:27.244Z'),
          } satisfies Partial<AlertEntity>,
        ]),
      },
      analysisClient: {
        getHealth: jest.fn().mockResolvedValue({
          service: 'analysis',
          stage: 'phase1_starter',
        }),
      },
      llmService: {
        generateMarketSummary: jest.fn(),
        getStatusSnapshot: jest.fn().mockReturnValue({
          status: 'normal',
          detail: 'Primary provider is healthy.',
          checked_at: '2026-04-09T10:00:00.000Z',
        }),
      },
    });

    const result = await service.getDashboardStatus();

    expect(result.alert.status).toBe('normal');
    expect(result.alert.detail).toContain('最近未发现');
  });

  it('prefers analysis runtime data-source status when health payload includes it', async () => {
    const service = createService({
      environmentRepository: {
        findOne: jest.fn(),
      },
      structureRepository: {
        findOne: jest.fn(),
      },
      indicatorRepository: {
        findOne: jest.fn(),
      },
      marketCandleRepository: {
        findOne: jest.fn().mockResolvedValue(null),
      },
      alertRepository: {
        find: jest.fn().mockResolvedValue([]),
      },
      analysisClient: {
        getHealth: jest.fn().mockResolvedValue({
          service: 'analysis',
          stage: 'phase1_starter',
          data_source: {
            status: 'normal',
            mode: 'ws',
            ws_connected: true,
            last_market_data_time: '2026-04-09T11:00:00.000Z',
            paused_signal_generation: false,
          },
        }),
      },
      llmService: {
        generateMarketSummary: jest.fn(),
        getStatusSnapshot: jest.fn().mockReturnValue({
          status: 'normal',
          detail: 'Primary provider is healthy.',
          checked_at: '2026-04-09T10:00:00.000Z',
        }),
      },
    });

    const result = await service.getDashboardStatus();

    expect(result.data_source.status).toBe('normal');
    expect(result.data_source.detail).toContain('analysis 运行态');
  });

  it('treats a fresh ws heartbeat as normal even when runtime status still says delayed', async () => {
    const service = createService({
      environmentRepository: {
        findOne: jest.fn(),
      },
      structureRepository: {
        findOne: jest.fn(),
      },
      indicatorRepository: {
        findOne: jest.fn(),
      },
      marketCandleRepository: {
        findOne: jest.fn().mockResolvedValue(null),
      },
      alertRepository: {
        find: jest.fn().mockResolvedValue([]),
      },
      analysisClient: {
        getHealth: jest.fn().mockResolvedValue({
          service: 'analysis',
          stage: 'phase1_starter',
          data_source: {
            status: 'delayed',
            mode: 'rest_polling',
            ws_connected: true,
            last_ws_data_time: new Date().toISOString(),
            last_market_data_time: '2026-04-10T03:25:00.000Z',
            paused_signal_generation: false,
          },
        }),
      },
      llmService: {
        generateMarketSummary: jest.fn(),
        getStatusSnapshot: jest.fn().mockReturnValue({
          status: 'normal',
          detail: 'Primary provider is healthy.',
          checked_at: '2026-04-10T03:30:00.000Z',
        }),
      },
    });

    const result = await service.getDashboardStatus();

    expect(result.data_source.status).toBe('normal');
    expect(result.data_source.detail).toContain('WS');
  });

  it('reuses a fresh summary snapshot within the short cache window', async () => {
    const environmentFindOne = jest.fn().mockResolvedValue({
      symbol: 'BTCUSDT',
      environment_label: 'uptrend_strong',
      alignment_status: 'mostly_aligned',
      strategy_bias: 'long',
      trade_permission: true,
      no_trade_reason: null,
      risk_level: 'low',
      snapshot_time: new Date('2026-04-09T10:00:00.000Z'),
    } satisfies Partial<EnvironmentSnapshotEntity>);
    const structureFindOne = jest.fn().mockResolvedValue({
      symbol: 'BTCUSDT',
      timeframe: '15m',
      structure_label: 'pullback_in_uptrend',
      structure_health: 'healthy',
    } satisfies Partial<StructureSnapshotEntity>);
    const generateMarketSummary = jest.fn().mockResolvedValue({
      summary: {
        summary_short: 'BTCUSDT holds an orderly uptrend.',
        summary_long: '15m remains aligned with higher timeframes.',
        strategy_hint: 'Favor patient long continuation entries.',
        risk_note: 'Watch nearby support.',
        tradable_summary: 'tradable',
      },
      run_status: 'success',
    });

    const service = createService({
      environmentRepository: {
        findOne: environmentFindOne,
      },
      structureRepository: {
        findOne: structureFindOne,
      },
      indicatorRepository: {
        findOne: jest.fn(),
      },
      marketCandleRepository: {
        findOne: jest.fn().mockResolvedValue(null),
      },
      alertRepository: {
        find: jest.fn(),
      },
      analysisClient: {
        getHealth: jest.fn(),
      },
      llmService: {
        generateMarketSummary,
        getStatusSnapshot: jest.fn(),
      },
    });

    await service.getLatestSummary({
      symbol: 'BTCUSDT',
    });
    await service.getLatestSummary({
      symbol: 'BTCUSDT',
    });

    expect(environmentFindOne).toHaveBeenCalledTimes(1);
    expect(structureFindOne).toHaveBeenCalledTimes(1);
    expect(generateMarketSummary).toHaveBeenCalledTimes(1);
  });

  it('reuses dashboard status within the short cache window', async () => {
    const marketFindOne = jest.fn().mockResolvedValue({
      candle_time: new Date(),
    } satisfies Partial<MarketCandleEntity>);
    const alertFind = jest.fn().mockResolvedValue([]);
    const getHealth = jest.fn().mockResolvedValue({
      service: 'analysis',
      stage: 'phase1_starter',
    });
    const getStatusSnapshot = jest.fn().mockReturnValue({
      status: 'normal',
      detail: 'Primary provider is healthy.',
      checked_at: '2026-04-09T10:00:00.000Z',
    });

    const service = createService({
      environmentRepository: {
        findOne: jest.fn(),
      },
      structureRepository: {
        findOne: jest.fn(),
      },
      indicatorRepository: {
        findOne: jest.fn(),
      },
      marketCandleRepository: {
        findOne: marketFindOne,
      },
      alertRepository: {
        find: alertFind,
      },
      analysisClient: {
        getHealth,
      },
      llmService: {
        generateMarketSummary: jest.fn(),
        getStatusSnapshot,
      },
    });

    await service.getDashboardStatus();
    await service.getDashboardStatus();

    expect(marketFindOne).toHaveBeenCalledTimes(1);
    expect(alertFind).toHaveBeenCalledTimes(1);
    expect(getHealth).toHaveBeenCalledTimes(1);
    expect(getStatusSnapshot).toHaveBeenCalledTimes(1);
  });

  it('builds dashboard overview from a single aggregated read', async () => {
    const service = createService({
      environmentRepository: {
        findOne: jest.fn().mockImplementation(({ where }: { where: { symbol: string } }) => {
          if (where.symbol === 'BTCUSDT') {
            return Promise.resolve({
              symbol: 'BTCUSDT',
              snapshot_time: new Date('2026-04-10T03:00:00.000Z'),
              environment_label: 'uptrend_strong',
              environment_confidence: '0.8200',
              strategy_bias: 'trend_following',
              trade_permission: true,
              no_trade_reason: null,
              context_4h: 'uptrend_strong',
              context_1h: 'uptrend_strong',
              context_15m: 'pullback_in_uptrend',
              context_5m: 'trigger_pending',
              alignment_status: 'aligned',
              risk_level: 'low',
            } satisfies Partial<EnvironmentSnapshotEntity>);
          }

          return Promise.resolve(null);
        }),
      },
      structureRepository: {
        findOne: jest.fn().mockImplementation(({ where }: { where: { symbol: string } }) => {
          if (where.symbol === 'BTCUSDT') {
            return Promise.resolve({
              symbol: 'BTCUSDT',
              timeframe: '15m',
              structure_label: 'pullback_support',
              support_zone_low: '84220.00000000',
              support_zone_high: '84260.00000000',
              resistance_zone_low: '84520.00000000',
              resistance_zone_high: '84640.00000000',
            } satisfies Partial<StructureSnapshotEntity>);
          }

          return Promise.resolve(null);
        }),
      },
      indicatorRepository: {
        findOne: jest.fn(),
      },
      marketCandleRepository: {
        findOne: jest
          .fn()
          .mockResolvedValueOnce({
            close: '84300.00000000',
          } satisfies Partial<MarketCandleEntity>)
          .mockResolvedValueOnce({
            candle_time: new Date(),
          } satisfies Partial<MarketCandleEntity>),
      },
      alertRepository: {
        find: jest.fn().mockResolvedValue([]),
      },
      signalRepository: {
        find: jest
          .fn()
          .mockResolvedValueOnce([
            {
              signal_uuid: 'sig_1',
              symbol: 'BTCUSDT',
              setup_type: 'trend_pullback',
              direction: 'long',
              environment_label: 'uptrend_strong',
              final_score: '82.0000',
              rule_score: '78.0000',
              llm_score: '88.0000',
              position_hint: 'medium',
              signal_status: 'watching',
              created_at: new Date('2026-04-10T03:01:00.000Z'),
            } satisfies Partial<SignalCandidateEntity>,
          ])
          .mockResolvedValueOnce([
            {
              signal_uuid: 'sig_1',
              symbol: 'BTCUSDT',
              setup_type: 'trend_pullback',
              direction: 'long',
              final_score: '82.0000',
              signal_status: 'watching',
            } satisfies Partial<SignalCandidateEntity>,
          ]),
        count: jest.fn().mockResolvedValueOnce(1).mockResolvedValueOnce(0),
      },
      symbolRepository: {
        find: jest.fn().mockResolvedValue([
          {
            symbol: 'BTCUSDT',
            base_asset: 'BTC',
            quote_asset: 'USDT',
            market_type: 'perp',
            is_active: true,
          } satisfies Partial<SymbolEntity>,
          {
            symbol: 'ETHUSDT',
            base_asset: 'ETH',
            quote_asset: 'USDT',
            market_type: 'perp',
            is_active: true,
          } satisfies Partial<SymbolEntity>,
        ]),
      },
      analysisClient: {
        getHealth: jest.fn().mockResolvedValue({
          service: 'analysis',
          stage: 'phase1_starter',
          data_source: {
            status: 'normal',
            mode: 'ws',
            ws_connected: true,
            last_market_data_time: new Date().toISOString(),
            last_ws_data_time: new Date().toISOString(),
            reconnect_count: 0,
            paused_signal_generation: false,
            incomplete_streams: [],
            last_ws_error: null,
            last_ws_error_time: null,
            last_rest_error: null,
            last_rest_error_time: null,
          },
        }),
      },
      llmService: {
        generateMarketSummary: jest.fn().mockResolvedValue({
          summary: {
            summary_short: 'BTC 保持顺势上行。',
            summary_long: 'BTC 的 4H 与 1H 继续维持同向上涨。',
            strategy_hint: '优先观察顺势回踩。',
            risk_note: '留意 5m 触发是否走弱。',
            tradable_summary: 'tradable',
          },
        }),
        getStatusSnapshot: jest.fn().mockReturnValue({
          status: 'normal',
          detail: 'LLM 正常。',
          checked_at: new Date().toISOString(),
        }),
      },
    });

    const result = await service.getDashboardOverview();

    expect(result.active_symbols).toHaveLength(2);
    expect(result.environments).toHaveLength(1);
    expect(result.summaries).toHaveLength(1);
    expect(result.pending_symbols).toEqual([
      expect.objectContaining({
        symbol: 'ETHUSDT',
      }),
    ]);
    expect(result.active_signal_count).toBe(1);
    expect(result.pushed_signal_count).toBe(0);
    expect(result.high_priority_signals).toHaveLength(1);
    expect(result.signals[0]?.signal_uuid).toBe('sig_1');
  });

  it('builds a symbol overview with diagnostics and pending state', async () => {
    const service = createService({
      environmentRepository: {
        findOne: jest.fn().mockResolvedValue(null),
      },
      structureRepository: {
        findOne: jest.fn().mockResolvedValue(null),
      },
      indicatorRepository: {
        findOne: jest.fn().mockResolvedValue(null),
      },
      marketCandleRepository: {
        findOne: jest.fn().mockResolvedValue(null),
        find: jest.fn().mockResolvedValue([
          {
            symbol: 'BTCUSDT',
            timeframe: '15m',
            candle_time: new Date('2026-04-10T03:25:00.000Z'),
            open: '84200.00000000',
            high: '84320.00000000',
            low: '84180.00000000',
            close: '84295.00000000',
            volume: '66.00000000',
            source: 'binance_ws',
          } satisfies Partial<MarketCandleEntity>,
        ]),
      },
      alertRepository: {
        find: jest.fn().mockResolvedValue([]),
      },
      signalRepository: {
        find: jest.fn().mockResolvedValue([]),
        count: jest.fn(),
      },
      symbolRepository: {
        findOne: jest.fn().mockResolvedValue({
          symbol: 'BTCUSDT',
          base_asset: 'BTC',
          quote_asset: 'USDT',
          market_type: 'perp',
          is_active: true,
        } satisfies Partial<SymbolEntity>),
        find: jest.fn().mockResolvedValue([
          {
            symbol: 'BTCUSDT',
            base_asset: 'BTC',
            quote_asset: 'USDT',
            market_type: 'perp',
            is_active: true,
          } satisfies Partial<SymbolEntity>,
        ]),
      },
      analysisClient: {
        getHealth: jest.fn().mockResolvedValue({
          service: 'analysis',
          stage: 'phase1_starter',
          data_source: {
            status: 'delayed',
            mode: 'rest_polling',
            ws_connected: false,
            last_market_data_time: '2026-04-10T03:25:00.000Z',
            last_rest_poll_time: '2026-04-10T03:26:00.000Z',
            reconnect_count: 2,
            paused_signal_generation: true,
            incomplete_streams: [],
            last_ws_error: 'demo ws error',
            last_ws_error_time: '2026-04-10T03:26:05.000Z',
            last_rest_error: null,
            last_rest_error_time: null,
          },
        }),
      },
      llmService: {
        generateMarketSummary: jest.fn(),
        getStatusSnapshot: jest.fn(),
      },
    });

    const result = await service.getSymbolOverview({
      symbol: 'BTCUSDT',
    });

    expect(result.symbol?.symbol).toBe('BTCUSDT');
    expect(result.state).toBe('data_delayed');
    expect(result.diagnostics?.last_ws_error).toBe('demo ws error');
    expect(result.candles).toHaveLength(1);
    expect(result.summary).toBeNull();
    expect(result.environment).toBeNull();
  });

  it('builds a terminal snapshot with overlays, strategies, and filtered active signals', async () => {
    const signalFind = jest.fn().mockResolvedValue([
      {
        signal_uuid: 'sig-btc-1',
        symbol: 'BTCUSDT',
        setup_type: 'trend_pullback',
        direction: 'long',
        environment_label: 'uptrend_strong',
        final_score: '82.1000',
        rule_score: '78.2000',
        llm_score: '88.0000',
        position_hint: 'medium',
        signal_status: 'watching',
        entry_zone_low: '84200.0000',
        entry_zone_high: '84400.0000',
        stop_loss: '83880.0000',
        take_profit_1: '84920.0000',
        take_profit_2: '85640.0000',
        created_at: new Date('2026-04-09T12:10:00.000Z'),
      } satisfies Partial<SignalCandidateEntity>,
      {
        signal_uuid: 'sig-btc-2',
        symbol: 'BTCUSDT',
        setup_type: 'breakout_confirm',
        direction: 'long',
        environment_label: 'uptrend_strong',
        final_score: '74.1000',
        rule_score: '70.0000',
        llm_score: '80.0000',
        position_hint: 'light',
        signal_status: 'triggered',
        entry_zone_low: '84600.0000',
        entry_zone_high: '84750.0000',
        stop_loss: '84220.0000',
        take_profit_1: '85380.0000',
        take_profit_2: '86120.0000',
        created_at: new Date('2026-04-09T12:20:00.000Z'),
      } satisfies Partial<SignalCandidateEntity>,
    ]);
    const service = createService({
      environmentRepository: {
        findOne: jest.fn().mockResolvedValue({
          symbol: 'BTCUSDT',
          environment_label: 'uptrend_strong',
          environment_confidence: '84.5000',
          strategy_bias: 'long',
          trade_permission: true,
          no_trade_reason: null,
          context_4h: 'uptrend_strong',
          context_1h: 'pullback_in_uptrend',
          context_15m: 'pullback_in_uptrend',
          context_5m: 'trigger_pending',
          alignment_status: 'mostly_aligned',
          risk_level: 'low',
          snapshot_time: new Date('2026-04-09T12:30:00.000Z'),
        } satisfies Partial<EnvironmentSnapshotEntity>),
      },
      structureRepository: {
        findOne: jest
          .fn()
          .mockImplementation(({ where }: { where: { timeframe: string } }) =>
            Promise.resolve({
              symbol: 'BTCUSDT',
              timeframe: where.timeframe,
              snapshot_time: new Date('2026-04-09T12:30:00.000Z'),
              structure_label:
                where.timeframe === '15m' ? 'pullback_in_uptrend' : 'uptrend_strong',
              breakout_status: 'breakout_pending',
              fake_break_status: 'none',
              structure_health: 'healthy',
              support_zone_low: '84220.0000',
              support_zone_high: '84410.0000',
              resistance_zone_low: '84980.0000',
              resistance_zone_high: '85160.0000',
              distance_to_support: '45.0000',
              distance_to_resistance: '510.0000',
            } satisfies Partial<StructureSnapshotEntity>),
          ),
      },
      indicatorRepository: {
        findOne: jest
          .fn()
          .mockImplementation(({ where }: { where: { timeframe: string } }) =>
            Promise.resolve({
              symbol: 'BTCUSDT',
              timeframe: where.timeframe,
              snapshot_time: new Date('2026-04-09T12:30:00.000Z'),
              ema7: '84520.0000',
              ema21: '84380.0000',
              ema55: '84060.0000',
              ema100: '83620.0000',
              ema200: '82840.0000',
              atr: '220.5000',
              volatility_score: '62.1000',
              trend_slope_score: '77.4000',
            } satisfies Partial<IndicatorSnapshotEntity>),
          ),
      },
      marketCandleRepository: {
        findOne: jest.fn().mockResolvedValue({
          symbol: 'BTCUSDT',
          timeframe: '15m',
          candle_time: new Date('2026-04-09T12:30:00.000Z'),
          open: '84420.0000',
          high: '84680.0000',
          low: '84360.0000',
          close: '84580.0000',
          volume: '1245.2200',
          source: 'binance',
        } satisfies Partial<MarketCandleEntity>),
        find: jest.fn().mockResolvedValue([
          {
            symbol: 'BTCUSDT',
            timeframe: '15m',
            candle_time: new Date('2026-04-09T12:00:00.000Z'),
            open: '84380.0000',
            high: '84540.0000',
            low: '84320.0000',
            close: '84460.0000',
            volume: '1180.1100',
            source: 'binance',
          } satisfies Partial<MarketCandleEntity>,
          {
            symbol: 'BTCUSDT',
            timeframe: '15m',
            candle_time: new Date('2026-04-09T12:15:00.000Z'),
            open: '84460.0000',
            high: '84640.0000',
            low: '84400.0000',
            close: '84540.0000',
            volume: '1210.4400',
            source: 'binance',
          } satisfies Partial<MarketCandleEntity>,
        ]),
      },
      alertRepository: {
        find: jest.fn(),
      },
      signalRepository: {
        find: signalFind,
        count: jest.fn(),
      },
      symbolRepository: {
        find: jest.fn().mockResolvedValue([
          {
            symbol: 'BTCUSDT',
            base_asset: 'BTC',
            quote_asset: 'USDT',
            market_type: 'perp',
            is_active: true,
          } satisfies Partial<SymbolEntity>,
          {
            symbol: 'ETHUSDT',
            base_asset: 'ETH',
            quote_asset: 'USDT',
            market_type: 'perp',
            is_active: true,
          } satisfies Partial<SymbolEntity>,
        ]),
        findOne: jest.fn(),
      },
      analysisClient: {
        getHealth: jest.fn(),
      },
      llmService: {
        generateMarketSummary: jest.fn(),
        getStatusSnapshot: jest.fn(),
      },
    });

    const result = await service.getTerminalSnapshot({
      symbol: 'BTCUSDT',
      timeframe: '15m',
      strategy: 'trend_pullback',
    });

    expect(result.symbol.symbol).toBe('BTCUSDT');
    expect(result.available_symbols).toHaveLength(2);
    expect(result.available_timeframes).toEqual(['4h', '1h', '15m', '5m']);
    expect(result.active_strategy).toBe('trend_pullback');
    expect(result.strategies.map((item) => item.key)).toEqual([
      'all',
      'trend_pullback',
      'breakout_confirm',
      'fake_break_reversal',
    ]);
    expect(result.active_signals).toHaveLength(1);
    expect(result.active_signals[0]?.signal_uuid).toBe('sig-btc-1');
    expect(result.overlay.levels).toEqual([
      {
        id: 'signal-entry',
        label: 'Entry Zone',
        kind: 'entry',
        low: '84200.0000',
        high: '84400.0000',
      },
      {
        id: 'signal-stop',
        label: 'Stop Loss',
        kind: 'stop',
        low: '83880.0000',
        high: null,
      },
      {
        id: 'signal-tp1',
        label: 'Take Profit 1',
        kind: 'target',
        low: '84920.0000',
        high: null,
      },
      {
        id: 'signal-tp2',
        label: 'Take Profit 2',
        kind: 'target',
        low: '85640.0000',
        high: null,
      },
      {
        id: 'structure-support',
        label: 'Support Zone',
        kind: 'support',
        low: '84220.0000',
        high: '84410.0000',
      },
      {
        id: 'structure-resistance',
        label: 'Resistance Zone',
        kind: 'resistance',
        low: '84980.0000',
        high: '85160.0000',
      },
    ]);
    expect(result.overlay.visibility_defaults).toEqual({
      signals: true,
      structure: true,
      context: true,
    });
    expect(signalFind).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          symbol: 'BTCUSDT',
        }),
      }),
    );
  });
});
