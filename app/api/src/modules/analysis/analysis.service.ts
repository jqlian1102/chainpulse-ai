import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { MoreThanOrEqual, Repository } from 'typeorm';

import { AlertEntity } from '../alert/alert.entity';
import { LlmService } from '../llm/llm.service';
import { MarketCandleEntity } from '../market/market-candle.entity';
import { SignalCandidateEntity } from '../signal/signal-candidate.entity';
import { SymbolEntity } from '../symbol/symbol.entity';
import { AnalysisClient } from './analysis.client';
import { AnalysisSummaryDto } from './dto/analysis-summary.dto';
import {
  DashboardDataSourceDiagnosticsDto,
  DashboardOverviewDto,
  DashboardOverviewEnvironmentDto,
  SymbolOverviewDto,
} from './dto/dashboard-overview.dto';
import { DashboardStatusDto } from './dto/dashboard-status.dto';
import { LatestAnalysisQueryDto } from './dto/latest-analysis-query.dto';
import {
  TerminalOverlayLevelDto,
  TerminalSignalDto,
  TerminalSnapshotDto,
  TerminalSnapshotQueryDto,
  TerminalStrategyOptionDto,
} from './dto/terminal-snapshot.dto';
import { EnvironmentSnapshotEntity } from './entities/environment-snapshot.entity';
import { IndicatorSnapshotEntity } from './entities/indicator-snapshot.entity';
import { StructureSnapshotEntity } from './entities/structure-snapshot.entity';

@Injectable()
export class AnalysisService {
  private readonly cacheTtlMs = 5_000;
  private readonly indicatorCache = new Map<
    string,
    { expiresAt: number; value: IndicatorSnapshotEntity }
  >();
  private readonly structureCache = new Map<
    string,
    { expiresAt: number; value: StructureSnapshotEntity }
  >();
  private readonly environmentCache = new Map<
    string,
    { expiresAt: number; value: EnvironmentSnapshotEntity }
  >();
  private readonly summaryCache = new Map<
    string,
    { expiresAt: number; value: AnalysisSummaryDto }
  >();
  private dashboardStatusCache:
    | { expiresAt: number; value: DashboardStatusDto }
    | null = null;
  private dashboardOverviewCache:
    | { expiresAt: number; value: DashboardOverviewDto }
    | null = null;
  private readonly symbolOverviewCache = new Map<
    string,
    { expiresAt: number; value: SymbolOverviewDto }
  >();
  private readonly terminalSnapshotCache = new Map<
    string,
    { expiresAt: number; value: TerminalSnapshotDto }
  >();

  constructor(
    @InjectRepository(IndicatorSnapshotEntity)
    private readonly indicatorRepository: Repository<IndicatorSnapshotEntity>,
    @InjectRepository(StructureSnapshotEntity)
    private readonly structureRepository: Repository<StructureSnapshotEntity>,
    @InjectRepository(EnvironmentSnapshotEntity)
    private readonly environmentRepository: Repository<EnvironmentSnapshotEntity>,
    @InjectRepository(MarketCandleEntity)
    private readonly marketCandleRepository: Repository<MarketCandleEntity>,
    @InjectRepository(AlertEntity)
    private readonly alertRepository: Repository<AlertEntity>,
    @InjectRepository(SignalCandidateEntity)
    private readonly signalRepository: Repository<SignalCandidateEntity>,
    @InjectRepository(SymbolEntity)
    private readonly symbolRepository: Repository<SymbolEntity>,
    private readonly analysisClient: AnalysisClient,
    private readonly llmService: LlmService,
  ) {}

  async getLatestIndicators(
    query: LatestAnalysisQueryDto,
  ): Promise<IndicatorSnapshotEntity> {
    const cacheKey = `${query.symbol}:${query.timeframe}`;
    const cached = this.indicatorCache.get(cacheKey);

    if (cached && cached.expiresAt > Date.now()) {
      return cached.value;
    }

    const snapshot = await this.indicatorRepository.findOne({
      where: {
        symbol: query.symbol,
        timeframe: query.timeframe,
      },
      order: {
        snapshot_time: 'DESC',
      },
    });

    if (!snapshot) {
      throw new NotFoundException('indicator snapshot not found');
    }

    this.indicatorCache.set(cacheKey, {
      expiresAt: Date.now() + this.cacheTtlMs,
      value: snapshot,
    });

    return snapshot;
  }

  async getLatestStructure(
    query: LatestAnalysisQueryDto,
  ): Promise<StructureSnapshotEntity> {
    const cacheKey = `${query.symbol}:${query.timeframe}`;
    const cached = this.structureCache.get(cacheKey);

    if (cached && cached.expiresAt > Date.now()) {
      return cached.value;
    }

    const snapshot = await this.structureRepository.findOne({
      where: {
        symbol: query.symbol,
        timeframe: query.timeframe,
      },
      order: {
        snapshot_time: 'DESC',
      },
    });

    if (!snapshot) {
      throw new NotFoundException('structure snapshot not found');
    }

    this.structureCache.set(cacheKey, {
      expiresAt: Date.now() + this.cacheTtlMs,
      value: snapshot,
    });

    return snapshot;
  }

  async getLatestEnvironment(
    query: LatestAnalysisQueryDto,
  ): Promise<EnvironmentSnapshotEntity> {
    const cached = this.environmentCache.get(query.symbol);

    if (cached && cached.expiresAt > Date.now()) {
      return cached.value;
    }

    const snapshot = await this.environmentRepository.findOne({
      where: {
        symbol: query.symbol,
      },
      order: {
        snapshot_time: 'DESC',
      },
    });

    if (!snapshot) {
      throw new NotFoundException('environment snapshot not found');
    }

    this.environmentCache.set(query.symbol, {
      expiresAt: Date.now() + this.cacheTtlMs,
      value: snapshot,
    });

    return snapshot;
  }

  async getLatestSummary(query: LatestAnalysisQueryDto): Promise<AnalysisSummaryDto> {
    const cacheKey = `${query.symbol}:${query.timeframe ?? '15m'}`;
    const cached = this.summaryCache.get(cacheKey);

    if (cached && cached.expiresAt > Date.now()) {
      return cached.value;
    }

    const [environment, structure, latest5mCandle, latest15mCandle] = await Promise.all([
      this.getLatestEnvironment(query),
      this.getLatestStructure({
        ...query,
        timeframe: query.timeframe ?? '15m',
      }),
      this.marketCandleRepository.findOne({
        where: {
          symbol: query.symbol,
          timeframe: '5m',
        },
        order: {
          candle_time: 'DESC',
        },
      }),
      this.marketCandleRepository.findOne({
        where: {
          symbol: query.symbol,
          timeframe: query.timeframe ?? '15m',
        },
        order: {
          candle_time: 'DESC',
        },
      }),
    ]);

    const summary = await this.llmService.generateMarketSummary({
      symbol: query.symbol,
      latest_price: latest5mCandle?.close ?? latest15mCandle?.close ?? '0',
      environment_label: environment.environment_label,
      context_4h: environment.context_4h ?? 'unknown',
      context_1h: environment.context_1h ?? 'unknown',
      context_15m:
        environment.context_15m ?? structure.structure_label ?? 'unknown',
      context_5m: environment.context_5m ?? 'unknown',
      alignment_status: environment.alignment_status ?? 'unknown',
      risk_level: environment.risk_level ?? 'unknown',
      trade_permission: environment.trade_permission,
      key_levels: {
        support: [
          structure.support_zone_low,
          structure.support_zone_high,
        ].filter((value): value is string => Boolean(value)),
        resistance: [
          structure.resistance_zone_low,
          structure.resistance_zone_high,
        ].filter((value): value is string => Boolean(value)),
      },
    });

    this.summaryCache.set(cacheKey, {
      expiresAt: Date.now() + this.cacheTtlMs,
      value: summary.summary,
    });

    return summary.summary;
  }

  async getLatestPriceSnapshot(
    symbol: string,
  ): Promise<{ price: string | null; time: string | null }> {
    const candle5m = await this.marketCandleRepository.findOne({
      where: { symbol, timeframe: '5m' },
      order: { candle_time: 'DESC' },
    });
    const candle15m = candle5m
      ? null
      : await this.marketCandleRepository.findOne({
          where: { symbol, timeframe: '15m' },
          order: { candle_time: 'DESC' },
        });
    const candle = candle5m ?? candle15m;

    return {
      price: candle?.close ?? null,
      time: candle?.candle_time?.toISOString() ?? null,
    };
  }

  async getDashboardStatus(): Promise<DashboardStatusDto> {
    if (this.dashboardStatusCache && this.dashboardStatusCache.expiresAt > Date.now()) {
      return this.dashboardStatusCache.value;
    }

    const checkedAt = new Date().toISOString();
    const [latestCandle, recentAlerts, analysisStatus, llmStatus] = await Promise.all([
      this.marketCandleRepository.findOne({
        where: {
          timeframe: '5m',
        },
        order: {
          candle_time: 'DESC',
        },
      }),
      this.alertRepository.find({
        order: {
          created_at: 'DESC',
        },
        take: 10,
      }),
      this.analysisClient
        .getHealth()
        .then((data) => ({ ok: true as const, data }))
        .catch(() => ({ ok: false as const, data: null })),
      this.llmService.getStatusSnapshot(),
    ]);

    const dataSourceStatus = analysisStatus.ok
      ? this.buildDataSourceStatusFromRuntime(analysisStatus.data.data_source, checkedAt) ??
        this.buildDataSourceStatus(latestCandle, checkedAt)
      : this.buildDataSourceStatus(latestCandle, checkedAt);

    const status = {
      data_source: dataSourceStatus,
      analysis: analysisStatus.ok
        ? {
            status: 'normal',
            detail: `${analysisStatus.data.service} 服务已响应（阶段：${analysisStatus.data.stage}）。`,
            checked_at: checkedAt,
          }
        : {
            status: 'error',
            detail: '分析引擎健康检查当前不可用。',
            checked_at: checkedAt,
          },
      llm: llmStatus,
      alert: this.buildAlertStatus(recentAlerts, checkedAt),
    };

    this.dashboardStatusCache = {
      expiresAt: Date.now() + this.cacheTtlMs,
      value: status,
    };

    return status;
  }

  async getDashboardOverview(): Promise<DashboardOverviewDto> {
    if (this.dashboardOverviewCache && this.dashboardOverviewCache.expiresAt > Date.now()) {
      return this.dashboardOverviewCache.value;
    }

    const [status, analysisHealth, activeSymbols, signals, activeSignalCount, pushedSignalCount] =
      await Promise.all([
        this.getDashboardStatus(),
        this.analysisClient
          .getHealth()
          .then((data) => ({ ok: true as const, data }))
          .catch(() => ({ ok: false as const, data: null })),
        this.symbolRepository.find({
          where: { is_active: true },
          order: { symbol: 'ASC' },
        }),
        this.signalRepository.find({
          order: { created_at: 'DESC' },
          take: 10,
        }),
        this.signalRepository.count({
          where: [
            { signal_status: 'watching' },
            { signal_status: 'triggered' },
            { signal_status: 'entered' },
          ],
        }),
        this.signalRepository.count({
          where: { signal_status: 'pushed' },
        }),
      ]);

    const highPrioritySignals = await this.signalRepository.find({
      where: [
        {
          signal_status: 'watching',
          final_score: MoreThanOrEqual('80'),
        },
        {
          signal_status: 'triggered',
          final_score: MoreThanOrEqual('80'),
        },
      ],
      order: {
        final_score: 'DESC',
        created_at: 'DESC',
      },
      take: 6,
    });

    const symbolSnapshots = await Promise.all(
      activeSymbols.map(async (symbol) => {
        try {
          const [environment, summary] = await Promise.all([
            this.getLatestEnvironment({
              symbol: symbol.symbol,
            }),
            this.getLatestSummary({
              symbol: symbol.symbol,
            }),
          ]);

          return {
            symbol: symbol.symbol,
            environment,
            summary,
            reason: null,
          };
        } catch {
          return {
            symbol: symbol.symbol,
            environment: null,
            summary: null,
            reason: '该标的已启用，但分析快照还未准备完成。',
          };
        }
      }),
    );

    const overview: DashboardOverviewDto = {
      active_symbols: activeSymbols.map((item) => ({
        symbol: item.symbol,
        base_asset: item.base_asset,
        quote_asset: item.quote_asset,
        market_type: item.market_type,
        is_active: item.is_active,
      })),
      environments: symbolSnapshots
        .filter((item) => item.environment !== null)
        .map((item) => ({
          symbol: item.environment!.symbol,
          snapshot_time: item.environment!.snapshot_time.toISOString(),
          environment_label: item.environment!.environment_label,
          environment_confidence: item.environment!.environment_confidence,
          strategy_bias: item.environment!.strategy_bias,
          trade_permission: item.environment!.trade_permission,
          no_trade_reason: item.environment!.no_trade_reason,
          context_4h: item.environment!.context_4h,
          context_1h: item.environment!.context_1h,
          context_15m: item.environment!.context_15m,
          context_5m: item.environment!.context_5m,
          alignment_status: item.environment!.alignment_status,
          risk_level: item.environment!.risk_level,
        })),
      summaries: symbolSnapshots
        .filter((item) => item.summary !== null)
        .map((item) => ({
          symbol: item.symbol,
          summary: item.summary!,
        })),
      pending_symbols: symbolSnapshots
        .filter((item) => item.reason !== null)
        .map((item) => ({
          symbol: item.symbol,
          reason: item.reason ?? '该标的数据尚未就绪。',
        })),
      status,
      diagnostics: {
        data_source: analysisHealth.ok
          ? this.buildDataSourceDiagnostics(analysisHealth.data.data_source)
          : null,
      },
      high_priority_signals: highPrioritySignals.map((item) => ({
        signal_uuid: item.signal_uuid,
        symbol: item.symbol,
        setup_type: item.setup_type,
        direction: item.direction,
        final_score: item.final_score,
        signal_status: item.signal_status,
      })),
      signals: signals.map((item) => ({
        signal_uuid: item.signal_uuid,
        symbol: item.symbol,
        setup_type: item.setup_type,
        direction: item.direction,
        environment_label: item.environment_label,
        final_score: item.final_score,
        rule_score: item.rule_score,
        llm_score: item.llm_score,
        position_hint: item.position_hint,
        signal_status: item.signal_status,
        created_at: item.created_at.toISOString(),
      })),
      active_signal_count: activeSignalCount,
      pushed_signal_count: pushedSignalCount,
    };

    this.dashboardOverviewCache = {
      expiresAt: Date.now() + this.cacheTtlMs,
      value: overview,
    };

    return overview;
  }

  async getSymbolOverview(query: LatestAnalysisQueryDto): Promise<SymbolOverviewDto> {
    const cacheKey = `symbol-overview:${query.symbol}`;
    const cached = this.symbolOverviewCache.get(cacheKey);

    if (cached && cached.expiresAt > Date.now()) {
      return cached.value;
    }

    const [analysisHealth, symbolOption, settingsSymbols, candles15m, latest5mCandles, signals] =
      await Promise.all([
      this.analysisClient
        .getHealth()
        .then((data) => ({ ok: true as const, data }))
        .catch(() => ({ ok: false as const, data: null })),
      this.symbolRepository.findOne({
        where: {
          symbol: query.symbol,
        },
      }),
      this.symbolRepository.find({
        where: { is_active: true },
        order: { symbol: 'ASC' },
      }),
      this.marketCandleRepository.find({
        where: {
          symbol: query.symbol,
          timeframe: '15m',
        },
        order: {
          candle_time: 'DESC',
        },
        take: 2,
      }),
      this.marketCandleRepository.find({
        where: {
          symbol: query.symbol,
          timeframe: '5m',
        },
        order: {
          candle_time: 'DESC',
        },
        take: 1,
      }),
      this.signalRepository.find({
        where: {
          symbol: query.symbol,
        },
        order: { created_at: 'DESC' },
        take: 10,
      }),
      ]);

    const activeTimeframes = ['4h', '1h', '15m', '5m'];
    const [environmentResult, summaryResult, indicators, structures] = await Promise.all([
      this.getLatestEnvironment({
        symbol: query.symbol,
      }).then(
        (value) => ({ ok: true as const, value }),
        () => ({ ok: false as const, value: null }),
      ),
      this.getLatestSummary({
        symbol: query.symbol,
      }).then(
        (value) => ({ ok: true as const, value }),
        () => ({ ok: false as const, value: null }),
      ),
      Promise.all(
        activeTimeframes.map(async (timeframe) => {
          try {
            return [
              timeframe,
              await this.getLatestIndicators({ symbol: query.symbol, timeframe }),
            ] as const;
          } catch {
            return [timeframe, null] as const;
          }
        }),
      ),
      Promise.all(
        activeTimeframes.map(async (timeframe) => {
          try {
            return [
              timeframe,
              await this.getLatestStructure({ symbol: query.symbol, timeframe }),
            ] as const;
          } catch {
            return [timeframe, null] as const;
          }
        }),
      ),
    ]);

    const diagnostics = analysisHealth.ok
      ? this.buildDataSourceDiagnostics(analysisHealth.data.data_source)
      : null;
    const activeSymbolSet = new Set(settingsSymbols.map((item) => item.symbol));
    const isActive = activeSymbolSet.has(query.symbol);
    const hasSnapshots = environmentResult.ok && summaryResult.ok;
    let state: SymbolOverviewDto['state'] = 'ready';
    let stateReason: string | null = null;

    if (!symbolOption || !isActive) {
      state = 'symbol_inactive';
      stateReason = '当前标的不在系统启用列表中。';
    } else if (
      diagnostics &&
      (diagnostics.status === 'delayed' || diagnostics.status === 'disconnected')
    ) {
      state = 'data_delayed';
      stateReason = diagnostics.current_action;
    } else if (!hasSnapshots) {
      state = 'snapshot_pending';
      stateReason = '该标的已启用，但分析快照还未准备完成。';
    }

    const overview: SymbolOverviewDto = {
      symbol: symbolOption
        ? {
            symbol: symbolOption.symbol,
            base_asset: symbolOption.base_asset,
            quote_asset: symbolOption.quote_asset,
            market_type: symbolOption.market_type,
            is_active: symbolOption.is_active,
          }
        : null,
      summary: summaryResult.ok ? summaryResult.value : null,
      environment: environmentResult.ok
        ? {
            symbol: environmentResult.value.symbol,
            snapshot_time: environmentResult.value.snapshot_time.toISOString(),
            environment_label: environmentResult.value.environment_label,
            environment_confidence: environmentResult.value.environment_confidence,
            strategy_bias: environmentResult.value.strategy_bias,
            trade_permission: environmentResult.value.trade_permission,
            no_trade_reason: environmentResult.value.no_trade_reason,
            context_4h: environmentResult.value.context_4h,
            context_1h: environmentResult.value.context_1h,
            context_15m: environmentResult.value.context_15m,
            context_5m: environmentResult.value.context_5m,
            alignment_status: environmentResult.value.alignment_status,
            risk_level: environmentResult.value.risk_level,
          }
        : null,
      diagnostics,
      latest_price_5m: latest5mCandles[0]
        ? {
            price: latest5mCandles[0].close,
            candle_time: latest5mCandles[0].candle_time.toISOString(),
          }
        : null,
      candles: candles15m
        .slice()
        .sort((left, right) => right.candle_time.getTime() - left.candle_time.getTime())
        .map((item) => ({
          symbol: item.symbol,
          timeframe: item.timeframe,
          candle_time: item.candle_time.toISOString(),
          open: item.open,
          high: item.high,
          low: item.low,
          close: item.close,
          volume: item.volume,
          source: item.source,
        })),
      active_timeframes: activeTimeframes,
      indicators: Object.fromEntries(
        indicators
          .filter(([, value]) => value !== null)
          .map(([timeframe, value]) => [
            timeframe,
            {
              symbol: value!.symbol,
              timeframe: value!.timeframe,
              snapshot_time: value!.snapshot_time.toISOString(),
              ema7: value!.ema7,
              ema21: value!.ema21,
              ema55: value!.ema55,
              ema100: value!.ema100,
              ema200: value!.ema200,
              atr: value!.atr,
              volatility_score: value!.volatility_score,
              trend_slope_score: value!.trend_slope_score,
            },
          ]),
      ),
      structures: Object.fromEntries(
        structures
          .filter(([, value]) => value !== null)
          .map(([timeframe, value]) => [
            timeframe,
            {
              symbol: value!.symbol,
              timeframe: value!.timeframe,
              snapshot_time: value!.snapshot_time.toISOString(),
              structure_label: value!.structure_label,
              recent_high: value!.recent_high,
              recent_low: value!.recent_low,
              breakout_status: value!.breakout_status,
              fake_break_status: value!.fake_break_status,
              structure_health: value!.structure_health,
              support_zone_low: value!.support_zone_low,
              support_zone_high: value!.support_zone_high,
              resistance_zone_low: value!.resistance_zone_low,
              resistance_zone_high: value!.resistance_zone_high,
              distance_to_support: value!.distance_to_support,
              distance_to_resistance: value!.distance_to_resistance,
            },
          ]),
      ),
      signals: signals.map((item) => ({
        signal_uuid: item.signal_uuid,
        symbol: item.symbol,
        setup_type: item.setup_type,
        direction: item.direction,
        environment_label: item.environment_label,
        final_score: item.final_score,
        rule_score: item.rule_score,
        llm_score: item.llm_score,
        position_hint: item.position_hint,
        signal_status: item.signal_status,
        created_at: item.created_at.toISOString(),
      })),
      state,
      state_reason: stateReason,
    };

    this.symbolOverviewCache.set(cacheKey, {
      expiresAt: Date.now() + this.cacheTtlMs,
      value: overview,
    });

    return overview;
  }

  async getTerminalSnapshot(
    query: TerminalSnapshotQueryDto,
  ): Promise<TerminalSnapshotDto> {
    const timeframe = query.timeframe ?? '15m';
    const strategy = query.strategy ?? 'all';
    const cacheKey = `${query.symbol}:${timeframe}:${strategy}`;
    const cached = this.terminalSnapshotCache.get(cacheKey);

    if (cached && cached.expiresAt > Date.now()) {
      return cached.value;
    }

    const activeTimeframes = ['4h', '1h', '15m', '5m'];
    const [
      symbolOption,
      availableSymbols,
      environmentResult,
      indicators,
      structures,
      candles,
      signals,
    ] = await Promise.all([
      this.symbolRepository.findOne({
        where: {
          symbol: query.symbol,
        },
      }),
      this.symbolRepository.find({
        where: { is_active: true },
        order: { symbol: 'ASC' },
      }),
      this.getLatestEnvironment({
        symbol: query.symbol,
      }).then(
        (value) => ({ ok: true as const, value }),
        () => ({ ok: false as const, value: null }),
      ),
      Promise.all(
        activeTimeframes.map(async (activeTimeframe) => {
          try {
            return [
              activeTimeframe,
              await this.getLatestIndicators({ symbol: query.symbol, timeframe: activeTimeframe }),
            ] as const;
          } catch {
            return [activeTimeframe, null] as const;
          }
        }),
      ),
      Promise.all(
        activeTimeframes.map(async (activeTimeframe) => {
          try {
            return [
              activeTimeframe,
              await this.getLatestStructure({ symbol: query.symbol, timeframe: activeTimeframe }),
            ] as const;
          } catch {
            return [activeTimeframe, null] as const;
          }
        }),
      ),
      this.marketCandleRepository.find({
        where: {
          symbol: query.symbol,
          timeframe,
        },
        order: {
          candle_time: 'ASC',
        },
        take: 120,
      }),
      this.signalRepository.find({
        where: {
          symbol: query.symbol,
        },
        order: {
          created_at: 'DESC',
        },
        take: 20,
      }),
    ]);

    const resolvedSymbolOption =
      symbolOption ?? availableSymbols.find((item) => item.symbol === query.symbol) ?? null;

    if (!resolvedSymbolOption) {
      throw new NotFoundException('resource not found');
    }

    const terminalSignals = signals
      .filter((item) => ['watching', 'triggered', 'entered'].includes(item.signal_status))
      .map((item) => this.mapTerminalSignal(item));
    const filteredSignals =
      strategy === 'all'
        ? terminalSignals
        : terminalSignals.filter((item) => item.setup_type === strategy);
    const selectedSignal = filteredSignals[0] ?? terminalSignals[0] ?? null;
    const selectedStructure =
      structures.find(([activeTimeframe, value]) => activeTimeframe === timeframe && value !== null)
        ?.[1] ?? null;

    const snapshot: TerminalSnapshotDto = {
      symbol: {
        symbol: resolvedSymbolOption.symbol,
        base_asset: resolvedSymbolOption.base_asset,
        quote_asset: resolvedSymbolOption.quote_asset,
        market_type: resolvedSymbolOption.market_type,
        is_active: resolvedSymbolOption.is_active,
      },
      available_symbols: availableSymbols.map((item) => ({
        symbol: item.symbol,
        base_asset: item.base_asset,
        quote_asset: item.quote_asset,
        market_type: item.market_type,
        is_active: item.is_active,
      })),
      selected_timeframe: timeframe,
      available_timeframes: activeTimeframes,
      active_strategy: strategy,
      strategies: this.buildTerminalStrategies(terminalSignals),
      environment: environmentResult.ok
        ? this.mapEnvironmentSnapshot(environmentResult.value)
        : null,
      indicators: Object.fromEntries(
        indicators
          .filter(([, value]) => value !== null)
          .map(([activeTimeframe, value]) => [
            activeTimeframe,
            {
              symbol: value!.symbol,
              timeframe: value!.timeframe,
              snapshot_time: value!.snapshot_time.toISOString(),
              ema7: value!.ema7,
              ema21: value!.ema21,
              ema55: value!.ema55,
              ema100: value!.ema100,
              ema200: value!.ema200,
              atr: value!.atr,
              volatility_score: value!.volatility_score,
              trend_slope_score: value!.trend_slope_score,
            },
          ]),
      ),
      structures: Object.fromEntries(
        structures
          .filter(([, value]) => value !== null)
          .map(([activeTimeframe, value]) => [
            activeTimeframe,
            {
              symbol: value!.symbol,
              timeframe: value!.timeframe,
              snapshot_time: value!.snapshot_time.toISOString(),
              structure_label: value!.structure_label,
              recent_high: value!.recent_high,
              recent_low: value!.recent_low,
              breakout_status: value!.breakout_status,
              fake_break_status: value!.fake_break_status,
              structure_health: value!.structure_health,
              support_zone_low: value!.support_zone_low,
              support_zone_high: value!.support_zone_high,
              resistance_zone_low: value!.resistance_zone_low,
              resistance_zone_high: value!.resistance_zone_high,
              distance_to_support: value!.distance_to_support,
              distance_to_resistance: value!.distance_to_resistance,
            },
          ]),
      ),
      candles: candles.map((item) => ({
        symbol: item.symbol,
        timeframe: item.timeframe,
        candle_time: item.candle_time.toISOString(),
        open: item.open,
        high: item.high,
        low: item.low,
        close: item.close,
        volume: item.volume,
        source: item.source,
      })),
      active_signals: filteredSignals,
      overlay: {
        levels: this.buildOverlayLevels(selectedSignal, selectedStructure),
        visibility_defaults: {
          signals: true,
          structure: true,
          context: true,
        },
      },
    };

    this.terminalSnapshotCache.set(cacheKey, {
      expiresAt: Date.now() + this.cacheTtlMs,
      value: snapshot,
    });

    return snapshot;
  }

  private buildDataSourceStatus(
    latestCandle: MarketCandleEntity | null,
    checkedAt: string,
  ): DashboardStatusDto['data_source'] {
    if (!latestCandle) {
      return {
        status: 'disconnected',
        detail: '当前还没有可用的 5 分钟 K 线。',
        checked_at: checkedAt,
      };
    }

    const ageMinutes = (Date.now() - latestCandle.candle_time.getTime()) / 60_000;

    if (ageMinutes <= 10) {
      return {
        status: 'normal',
        detail: `最新 5 分钟 K 线距今 ${Math.floor(ageMinutes)} 分钟。`,
        checked_at: checkedAt,
      };
    }

    if (ageMinutes <= 60) {
      return {
        status: 'delayed',
        detail: `最新 5 分钟 K 线已有 ${Math.floor(ageMinutes)} 分钟未更新。`,
        checked_at: checkedAt,
      };
    }

    return {
      status: 'disconnected',
      detail: `最新 5 分钟 K 线已有 ${Math.floor(ageMinutes)} 分钟未更新。`,
      checked_at: checkedAt,
    };
  }

  private buildDataSourceStatusFromRuntime(
    runtimeDataSource:
      | {
          status?: string;
          mode?: string;
          ws_connected?: boolean;
          last_ws_data_time?: string | null;
          last_market_data_time?: string | null;
          paused_signal_generation?: boolean;
        }
      | undefined,
    checkedAt: string,
  ): DashboardStatusDto['data_source'] | null {
    if (!runtimeDataSource?.status) {
      return null;
    }

    const statusMap: Record<string, string> = {
      normal: 'normal',
      delayed: 'delayed',
      disconnected: 'disconnected',
    };
    const freshWsHeartbeat =
      runtimeDataSource.ws_connected &&
      runtimeDataSource.last_ws_data_time &&
      Date.now() - new Date(runtimeDataSource.last_ws_data_time).getTime() <= 120_000;
    const nextStatus = freshWsHeartbeat
      ? 'normal'
      : (statusMap[runtimeDataSource.status] ?? 'degraded');
    const modeLabel = freshWsHeartbeat
      ? 'WS'
      : runtimeDataSource.mode === 'rest_polling'
        ? 'REST 轮询'
        : 'WS';

    if (runtimeDataSource.last_market_data_time) {
      const marketTime = this.formatUtcToShanghai(runtimeDataSource.last_market_data_time);
      return {
        status: nextStatus,
        detail: freshWsHeartbeat
          ? `analysis 运行态显示 WS 心跳正常，最新市场数据时间 ${marketTime}。`
          : `analysis 运行态显示数据源模式为 ${modeLabel}，最新市场数据时间 ${marketTime}。`,
        checked_at: checkedAt,
      };
    }

    return {
      status: nextStatus,
      detail: `analysis 运行态显示数据源模式为 ${modeLabel}，当前还没有最新市场时间戳。`,
      checked_at: checkedAt,
    };
  }

  private buildAlertStatus(
    recentAlerts: AlertEntity[],
    checkedAt: string,
  ): DashboardStatusDto['alert'] {
    const activeRetryingAlert = recentAlerts.find((item) => item.delivery_status === 'retrying');

    if (activeRetryingAlert) {
      return {
        status: 'retrying',
        detail: 'Telegram 推送正在重试队列消息。',
        checked_at: checkedAt,
      };
    }

    const latestTerminalAlert = recentAlerts.find(
      (item) => item.delivery_status === 'failed' || item.delivery_status === 'sent',
    );

    if (latestTerminalAlert?.delivery_status === 'failed') {
      return {
        status: 'failed',
        detail: '最近检测到 Telegram 推送失败。',
        checked_at: checkedAt,
      };
    }

    return {
      status: 'normal',
      detail: '最近未发现 Telegram 推送异常。',
      checked_at: checkedAt,
    };
  }

  private buildTerminalStrategies(signals: TerminalSignalDto[]): TerminalStrategyOptionDto[] {
    const supportedStrategies = [
      { key: 'all', label: '全部策略' },
      { key: 'trend_pullback', label: '趋势回踩确认' },
      { key: 'breakout_confirm', label: '结构突破确认' },
      { key: 'fake_break_reversal', label: '假突破反转' },
    ] as const;

    return supportedStrategies.map((item) => ({
      key: item.key,
      label: item.label,
      signal_count:
        item.key === 'all'
          ? signals.length
          : signals.filter((signal) => signal.setup_type === item.key).length,
      enabled:
        item.key === 'all'
          ? signals.length > 0
          : signals.some((signal) => signal.setup_type === item.key),
    }));
  }

  private buildOverlayLevels(
    signal: TerminalSignalDto | null,
    structure: StructureSnapshotEntity | null,
  ): TerminalOverlayLevelDto[] {
    const levels: TerminalOverlayLevelDto[] = [];

    if (signal) {
      levels.push({
        id: 'signal-entry',
        label: 'Entry Zone',
        kind: 'entry',
        low: signal.entry_zone_low,
        high: signal.entry_zone_high,
      });
      levels.push({
        id: 'signal-stop',
        label: 'Stop Loss',
        kind: 'stop',
        low: signal.stop_loss,
        high: null,
      });
      levels.push({
        id: 'signal-tp1',
        label: 'Take Profit 1',
        kind: 'target',
        low: signal.take_profit_1,
        high: null,
      });
      levels.push({
        id: 'signal-tp2',
        label: 'Take Profit 2',
        kind: 'target',
        low: signal.take_profit_2,
        high: null,
      });
    }

    if (structure) {
      levels.push({
        id: 'structure-support',
        label: 'Support Zone',
        kind: 'support',
        low: structure.support_zone_low,
        high: structure.support_zone_high,
      });
      levels.push({
        id: 'structure-resistance',
        label: 'Resistance Zone',
        kind: 'resistance',
        low: structure.resistance_zone_low,
        high: structure.resistance_zone_high,
      });
    }

    return levels.filter((item) => item.low !== null || item.high !== null);
  }

  private mapEnvironmentSnapshot(
    snapshot: EnvironmentSnapshotEntity,
  ): DashboardOverviewEnvironmentDto {
    return {
      symbol: snapshot.symbol,
      snapshot_time: snapshot.snapshot_time.toISOString(),
      environment_label: snapshot.environment_label,
      environment_confidence: snapshot.environment_confidence,
      strategy_bias: snapshot.strategy_bias,
      trade_permission: snapshot.trade_permission,
      no_trade_reason: snapshot.no_trade_reason,
      context_4h: snapshot.context_4h,
      context_1h: snapshot.context_1h,
      context_15m: snapshot.context_15m,
      context_5m: snapshot.context_5m,
      alignment_status: snapshot.alignment_status,
      risk_level: snapshot.risk_level,
    };
  }

  private mapTerminalSignal(signal: SignalCandidateEntity): TerminalSignalDto {
    return {
      signal_uuid: signal.signal_uuid,
      symbol: signal.symbol,
      setup_type: signal.setup_type,
      direction: signal.direction,
      environment_label: signal.environment_label,
      final_score: signal.final_score,
      rule_score: signal.rule_score,
      llm_score: signal.llm_score,
      position_hint: signal.position_hint,
      signal_status: signal.signal_status,
      created_at: signal.created_at.toISOString(),
      entry_zone_low: signal.entry_zone_low,
      entry_zone_high: signal.entry_zone_high,
      stop_loss: signal.stop_loss,
      take_profit_1: signal.take_profit_1,
      take_profit_2: signal.take_profit_2,
    };
  }

  private formatUtcToShanghai(value: string): string {
    return new Date(value).toLocaleString('zh-CN', {
      hour12: false,
      timeZone: 'Asia/Shanghai',
    });
  }

  private buildDataSourceDiagnostics(
    runtimeDataSource:
      | {
          status?: string;
          mode?: string;
          ws_connected?: boolean;
          last_ws_data_time?: string | null;
          last_market_data_time?: string | null;
          last_rest_poll_time?: string | null;
          reconnect_count?: number;
          paused_signal_generation?: boolean;
          last_ws_error?: string | null;
          last_ws_error_time?: string | null;
          last_rest_error?: string | null;
          last_rest_error_time?: string | null;
          last_backfill_reason?: string | null;
          last_backfill_time?: string | null;
          last_backfill_symbol?: string | null;
          last_backfill_timeframe?: string | null;
          last_backfill_missing?: number | null;
          last_backfill_limit?: number | null;
        }
      | undefined,
  ): DashboardDataSourceDiagnosticsDto | null {
    if (!runtimeDataSource) {
      return null;
    }

    const lastTimestamp =
      runtimeDataSource.last_ws_data_time ?? runtimeDataSource.last_market_data_time ?? null;
    const freshnessSeconds = lastTimestamp
      ? Math.max(0, Math.floor((Date.now() - new Date(lastTimestamp).getTime()) / 1000))
      : null;

    return {
      status: runtimeDataSource.status ?? 'unknown',
      mode: runtimeDataSource.mode ?? 'unknown',
      ws_connected: Boolean(runtimeDataSource.ws_connected),
      paused_signal_generation: Boolean(runtimeDataSource.paused_signal_generation),
      last_ws_data_time: runtimeDataSource.last_ws_data_time ?? null,
      last_market_data_time: runtimeDataSource.last_market_data_time ?? null,
      last_rest_poll_time: runtimeDataSource.last_rest_poll_time ?? null,
      reconnect_count: runtimeDataSource.reconnect_count ?? 0,
      last_ws_error: runtimeDataSource.last_ws_error ?? null,
      last_ws_error_time: runtimeDataSource.last_ws_error_time ?? null,
      last_rest_error: runtimeDataSource.last_rest_error ?? null,
      last_rest_error_time: runtimeDataSource.last_rest_error_time ?? null,
      last_backfill_reason: runtimeDataSource.last_backfill_reason ?? null,
      last_backfill_time: runtimeDataSource.last_backfill_time ?? null,
      last_backfill_symbol: runtimeDataSource.last_backfill_symbol ?? null,
      last_backfill_timeframe: runtimeDataSource.last_backfill_timeframe ?? null,
      last_backfill_missing: runtimeDataSource.last_backfill_missing ?? null,
      last_backfill_limit: runtimeDataSource.last_backfill_limit ?? null,
      freshness_seconds: freshnessSeconds,
      current_action: this.buildDataSourceCurrentAction(
        runtimeDataSource.status ?? 'unknown',
        Boolean(runtimeDataSource.ws_connected),
        Boolean(runtimeDataSource.paused_signal_generation),
        runtimeDataSource.last_ws_error ?? null,
        runtimeDataSource.last_rest_error ?? null,
      ),
    };
  }

  private buildDataSourceCurrentAction(
    status: string,
    wsConnected: boolean,
    pausedSignalGeneration: boolean,
    lastWsError: string | null,
    lastRestError: string | null,
  ): string {
    if (status === 'normal' && wsConnected && !pausedSignalGeneration) {
      return '行情接收正常，分析链路可继续自动刷新。';
    }

    if (lastWsError) {
      return `当前 WebSocket 最近一次错误为：${lastWsError}。建议优先检查 analysis 日志与网络代理设置。`;
    }

    if (lastRestError) {
      return `当前 REST 轮询最近一次错误为：${lastRestError}。建议检查 Binance REST 连通性。`;
    }

    if (pausedSignalGeneration) {
      return '行情链路已暂停信号生成，建议先等待最新行情恢复，再观察快照刷新。';
    }

    if (status === 'delayed') {
      return '行情更新延迟，建议确认 analysis 是否仍在持续收到 5m 收盘数据。';
    }

    return '当前数据链路未完全恢复，建议优先检查 analysis 服务运行态。';
  }
}
