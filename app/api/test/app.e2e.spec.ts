import { Test } from '@nestjs/testing';
import { InternalServerErrorException } from '@nestjs/common';
import { lastValueFrom, of } from 'rxjs';

import { ResponseTransformInterceptor } from '../src/common/interceptors/response-transform.interceptor';
import { AnalysisController } from '../src/modules/analysis/analysis.controller';
import { AnalysisService } from '../src/modules/analysis/analysis.service';
import { HealthController } from '../src/modules/health/health.controller';
import { JobsController } from '../src/modules/jobs/jobs.controller';
import { JobsService } from '../src/modules/jobs/jobs.service';
import { KnowledgeController } from '../src/modules/knowledge/knowledge.controller';
import { KnowledgeService } from '../src/modules/knowledge/knowledge.service';
import { LlmController } from '../src/modules/llm/llm.controller';
import { LlmAuditService } from '../src/modules/llm/llm-audit.service';
import { ReviewController } from '../src/modules/review/review.controller';
import { ReviewService } from '../src/modules/review/review.service';
import { SettingController } from '../src/modules/setting/setting.controller';
import { SettingService } from '../src/modules/setting/setting.service';
import { SignalController } from '../src/modules/signal/signal.controller';
import { SignalService } from '../src/modules/signal/signal.service';
import { SymbolController } from '../src/modules/symbol/symbol.controller';
import { SymbolService } from '../src/modules/symbol/symbol.service';
import { TradeController } from '../src/modules/trade/trade.controller';
import { TradeService } from '../src/modules/trade/trade.service';

describe('API starter routes', () => {
  let analysisController: AnalysisController;
  let healthController: HealthController;
  let jobsController: JobsController;
  let knowledgeController: KnowledgeController;
  let llmController: LlmController;
  let reviewController: ReviewController;
  let settingController: SettingController;
  let symbolController: SymbolController;
  let signalController: SignalController;
  let tradeController: TradeController;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [
        AnalysisController,
        HealthController,
        SymbolController,
        SignalController,
        JobsController,
        KnowledgeController,
        LlmController,
        SettingController,
        TradeController,
        ReviewController,
      ],
      providers: [
        {
          provide: SymbolService,
          useValue: {
            list: async () => [
              {
                symbol: 'BTCUSDT',
                base_asset: 'BTC',
                quote_asset: 'USDT',
                market_type: 'perp',
                is_active: true,
              },
            ],
          },
        },
        {
          provide: JobsService,
          useValue: {
            getById: async (jobId: string) => ({
              job_id: jobId,
              status: 'success',
              started_at: '2026-04-08T12:00:00.000Z',
              finished_at: '2026-04-08T12:00:03.000Z',
            }),
          },
        },
        {
          provide: SignalService,
          useValue: {
            list: async () => ({
              list: [
                {
                  signal_uuid: 'sig_btc_20260408_001',
                  symbol: 'BTCUSDT',
                  direction: 'long',
                  setup_type: 'trend_pullback',
                  final_score: '74.0000',
                  signal_status: 'watching',
                },
              ],
              pagination: {
                page: 1,
                page_size: 20,
                total: 1,
              },
            }),
            getByUuid: async () => ({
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
              risk_flags: ['trend_intact', 'support_retest'],
              score_breakdown: [
                {
                  score_item: 'environment',
                  score_value: '18.0000',
                  max_value: '20.0000',
                  score_source: 'rule',
                },
              ],
              do_reason:
                '1H and 15m remain aligned, with price retesting support inside an active uptrend.',
              no_trade_reason: null,
            }),
            recalculate: async ({ symbol }: { symbol: string }) => ({
              job_id: `job_${symbol.toLowerCase()}`,
              status: 'queued',
            }),
            getHighPriority: async () => [
              {
                signal_uuid: 'sig_btc_20260408_009',
                symbol: 'BTCUSDT',
                setup_type: 'trend_pullback',
                direction: 'long',
                final_score: '82.0000',
                signal_status: 'watching',
              },
            ],
            skip: async (signalUuid: string) => ({
              signal_uuid: signalUuid,
              signal_status: 'user_skipped',
            }),
          },
        },
        {
          provide: LlmAuditService,
          useValue: {
            list: async () => ({
              list: [
                {
                  run_uuid: 'llm_run_001',
                  task_type: 'signal_judge',
                  related_entity_type: 'signal',
                  related_entity_id: 'sig_btc_20260408_001',
                  model_name: 'gpt-4o',
                  prompt_version: 'signal_judge_v1',
                  status: 'success',
                  token_in: 100,
                  token_out: 40,
                  latency_ms: 1200,
                  error_message: null,
                  created_at: '2026-04-09T10:00:00.000Z',
                },
              ],
              pagination: {
                page: 1,
                page_size: 20,
                total: 1,
              },
            }),
            getByRunUuid: async () => ({
              run_uuid: 'llm_run_001',
              task_type: 'signal_judge',
              related_entity_type: 'signal',
              related_entity_id: 'sig_btc_20260408_001',
              model_name: 'gpt-4o',
              prompt_version: 'signal_judge_v1',
              input_payload: { symbol: 'BTCUSDT' },
              output_payload: { judge_label: 'cautious' },
              token_in: 100,
              token_out: 40,
              latency_ms: 1200,
              status: 'success',
              error_message: null,
              created_at: '2026-04-09T10:00:00.000Z',
            }),
          },
        },
        {
          provide: TradeService,
          useValue: {
            previewExecution: async () => ({
              signal_uuid: 'sig_btc_20260408_001',
              symbol: 'BTCUSDT',
              direction: 'long',
              can_execute: true,
              execution_mode: 'manual_confirm',
              blockers: [],
              warnings: ['当前建议轻仓执行。'],
              recommended_position_hint: 'light',
              entry_zone_low: '84120.00000000',
              entry_zone_high: '84160.00000000',
              suggested_entry_price: '84140.00000000',
              stop_loss: '83980.00000000',
              take_profit: '84850.00000000',
              rr_estimate: '1.8000',
              expires_at: '2026-04-08T16:00:00.000Z',
            }),
            create: async () => ({
              trade_uuid: 'trade_001',
              signal_uuid: 'sig_btc_20260408_001',
              symbol: 'BTCUSDT',
              direction: 'long',
              entered_at: '2026-04-08T12:05:00.000Z',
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
              created_at: '2026-04-08T12:05:00.000Z',
              updated_at: '2026-04-08T12:05:00.000Z',
            }),
            update: async () => ({
              trade_uuid: 'trade_001',
              signal_uuid: 'sig_btc_20260408_001',
              symbol: 'BTCUSDT',
              direction: 'long',
              entered_at: '2026-04-08T12:05:00.000Z',
              entry_price: '84310.00000000',
              exited_at: '2026-04-08T14:20:00.000Z',
              exit_price: '84860.00000000',
              stop_loss: '83980.00000000',
              take_profit: '84850.00000000',
              result_label: 'tp_hit',
              pnl_amount: '550.00000000',
              pnl_percent: '0.6500',
              rr_realized: '1.9000',
              executed_by_user: true,
              followed_plan: true,
              execution_notes: '按计划进场',
              created_at: '2026-04-08T12:05:00.000Z',
              updated_at: '2026-04-08T14:20:00.000Z',
            }),
            list: async () => ({
              list: [
                {
                  trade_uuid: 'trade_001',
                  signal_uuid: 'sig_btc_20260408_001',
                  symbol: 'BTCUSDT',
                  direction: 'long',
                  entered_at: '2026-04-08T12:05:00.000Z',
                  entry_price: '84310.00000000',
                  exited_at: '2026-04-08T14:20:00.000Z',
                  exit_price: '84860.00000000',
                  stop_loss: '83980.00000000',
                  take_profit: '84850.00000000',
                  result_label: 'tp_hit',
                  pnl_amount: '550.00000000',
                  pnl_percent: '0.6500',
                  rr_realized: '1.9000',
                  executed_by_user: true,
                  followed_plan: true,
                  execution_notes: '按计划进场',
                  created_at: '2026-04-08T12:05:00.000Z',
                  updated_at: '2026-04-08T14:20:00.000Z',
                },
              ],
              pagination: {
                page: 1,
                page_size: 20,
                total: 1,
              },
            }),
            getByUuid: async () => ({
              trade_uuid: 'trade_001',
              signal_uuid: 'sig_btc_20260408_001',
              symbol: 'BTCUSDT',
              direction: 'long',
              entered_at: '2026-04-08T12:05:00.000Z',
              entry_price: '84310.00000000',
              exited_at: '2026-04-08T14:20:00.000Z',
              exit_price: '84860.00000000',
              stop_loss: '83980.00000000',
              take_profit: '84850.00000000',
              result_label: 'tp_hit',
              pnl_amount: '550.00000000',
              pnl_percent: '0.6500',
              rr_realized: '1.9000',
              executed_by_user: true,
              followed_plan: true,
              execution_notes: '按计划进场',
              created_at: '2026-04-08T12:05:00.000Z',
              updated_at: '2026-04-08T14:20:00.000Z',
            }),
          },
        },
        {
          provide: ReviewService,
          useValue: {
            enqueueTradeReview: async () => ({
              job_id: 'trade-review:11',
              status: 'queued',
            }),
            getTradeReview: async () => ({
              trade_uuid: 'trade_001',
              review_time: '2026-04-09T04:00:00.000Z',
              execution_quality: 'good',
              outcome_quality: 'good',
              model_effectiveness: '趋势回踩模型在本次环境中有效。',
              review_summary: '盈利主要来自顺势环境与计划执行一致。',
              key_lesson: '继续等待确认后入场。',
              next_time_suggestion: '继续记录分批止盈执行。',
              tags: ['trend_pullback', 'tp_hit'],
              review_status: 'completed',
              created_at: '2026-04-09T04:00:01.000Z',
            }),
            getPeriodReview: async () => ({
              review_type: 'weekly',
              period_start: '2026-04-07T00:00:00.000Z',
              period_end: '2026-04-13T23:59:59.000Z',
              total_trades: 4,
              win_rate: '0.5000',
              avg_rr: '1.1200',
              best_setup_type: 'trend_pullback',
              worst_setup_type: 'breakout_confirm',
              summary: {
                overview: '本周共完成 4 笔交易，整体胜率保持在 50%。',
                strongest_edge: '趋势回踩在顺势环境中仍然最稳定。',
                weakest_edge: '突破确认在震荡周表现偏弱。',
              },
              high_risk_patterns: ['震荡区追突破'],
              execution_biases: ['个别单子未完全按计划执行'],
              review_status: 'completed',
              created_at: '2026-04-09T04:00:01.000Z',
            }),
          },
        },
        {
          provide: KnowledgeService,
          useValue: {
            list: async () => ({
              list: [
                {
                  id: '1',
                  knowledge_type: 'success_pattern',
                  setup_type: 'trend_pullback',
                  market_condition: 'uptrend_strong',
                  title: '趋势回踩在顺势环境中更稳',
                  summary: '优先做顺势回踩。',
                  success_pattern: '顺势回踩 + 支撑确认',
                  failure_pattern: '逆势接回踩',
                  suggested_action: '顺势环境优先启用',
                  sample_size: 12,
                  win_rate: '0.5833',
                  confidence_level: 'low',
                  source_review_ids: ['17'],
                  is_active: true,
                  superseded_by: null,
                  created_at: '2026-04-09T10:00:00.000Z',
                  updated_at: '2026-04-09T10:00:00.000Z',
                },
              ],
              pagination: {
                page: 1,
                page_size: 20,
                total: 1,
              },
            }),
            getById: async () => ({
              id: '1',
              knowledge_type: 'success_pattern',
              setup_type: 'trend_pullback',
              market_condition: 'uptrend_strong',
              title: '趋势回踩在顺势环境中更稳',
              summary: '优先做顺势回踩。',
              success_pattern: '顺势回踩 + 支撑确认',
              failure_pattern: '逆势接回踩',
              suggested_action: '顺势环境优先启用',
              sample_size: 12,
              win_rate: '0.5833',
              confidence_level: 'low',
              source_review_ids: ['17'],
              is_active: true,
              superseded_by: null,
              created_at: '2026-04-09T10:00:00.000Z',
              updated_at: '2026-04-09T10:00:00.000Z',
            }),
          },
        },
        {
          provide: SettingService,
          useValue: {
            getSettings: async () => ({
              active_symbols: ['BTCUSDT', 'ETHUSDT'],
              active_timeframes: ['4h', '1h', '15m', '5m'],
              min_rr: 1.5,
              score_threshold_push: 65,
              signal_expire_hours: 4,
              telegram_enabled: true,
              llm_enabled: true,
              llm_primary_model: 'gpt-4o',
              llm_backup_model: 'gpt-4o-mini',
            }),
            updateSettings: async () => ({
              active_symbols: ['BTCUSDT', 'ETHUSDT'],
              active_timeframes: ['4h', '1h', '15m', '5m'],
              min_rr: 1.8,
              score_threshold_push: 68,
              signal_expire_hours: 6,
              telegram_enabled: false,
              llm_enabled: true,
              llm_primary_model: 'gpt-4.1',
              llm_backup_model: 'gpt-4.1-mini',
            }),
          },
        },
        {
          provide: AnalysisService,
          useValue: {
            getLatestIndicators: async () => ({
              symbol: 'BTCUSDT',
            }),
            getLatestStructure: async () => ({
              symbol: 'BTCUSDT',
            }),
            getLatestEnvironment: async () => ({
              symbol: 'BTCUSDT',
            }),
            getLatestSummary: async () => ({
              summary_short: 'BTCUSDT remains in uptrend_strong.',
              summary_long: 'BTCUSDT remains in uptrend_strong with pullback_in_uptrend structure.',
              strategy_hint: 'Favor long continuation setups.',
              risk_note: 'Risk remains contained while alignment holds.',
              tradable_summary: 'tradable',
            }),
            getDashboardStatus: async () => ({
              data_source: { status: 'normal', detail: 'Fresh 5m candle.', checked_at: '2026-04-09T10:00:00.000Z' },
              analysis: { status: 'normal', detail: 'Analysis healthcheck responded.', checked_at: '2026-04-09T10:00:00.000Z' },
              llm: { status: 'degraded', detail: 'Phase 1 fallback mode.', checked_at: '2026-04-09T10:00:00.000Z' },
              alert: { status: 'normal', detail: 'No recent alert failures.', checked_at: '2026-04-09T10:00:00.000Z' },
            }),
          },
        },
      ],
    }).compile();

    healthController = moduleRef.get(HealthController);
    jobsController = moduleRef.get(JobsController);
    knowledgeController = moduleRef.get(KnowledgeController);
    llmController = moduleRef.get(LlmController);
    reviewController = moduleRef.get(ReviewController);
    settingController = moduleRef.get(SettingController);
    symbolController = moduleRef.get(SymbolController);
    signalController = moduleRef.get(SignalController);
    tradeController = moduleRef.get(TradeController);
    analysisController = moduleRef.get(AnalysisController);
  });

  async function wrapResponse<T>(value: T): Promise<{ code: number; message: string; data: T }> {
    const interceptor = new ResponseTransformInterceptor<T>();

    return lastValueFrom(
      interceptor.intercept({} as never, {
        handle: () => of(value),
      }),
    );
  }

  it('wraps health responses in the documented envelope', async () => {
    const response = await wrapResponse(healthController.getHealth());

    expect(response).toEqual({
      code: 0,
      message: 'ok',
      data: {
        service: 'api',
        stage: 'phase1_starter',
      },
    });
  });

  it('returns symbols in the documented envelope', async () => {
    const response = await wrapResponse(await symbolController.list());

    expect(response.code).toBe(0);
    expect(response.data[0].symbol).toBe('BTCUSDT');
  });

  it('returns paginated signal data in the documented envelope', async () => {
    const response = await wrapResponse(await signalController.list({}));

    expect(response.code).toBe(0);
    expect(response.data.pagination.total).toBe(1);
    expect(response.data.list[0].signal_uuid).toBe('sig_btc_20260408_001');
  });

  it('returns richer signal detail in the documented envelope', async () => {
    const response = await wrapResponse(
      await signalController.getByUuid('sig_btc_20260408_001'),
    );

    expect(response.code).toBe(0);
    expect(response.data.signal_uuid).toBe('sig_btc_20260408_001');
    expect(response.data.context_4h).toBe('uptrend_strong');
    expect(response.data.entry_zone_low).toBe('84120.00000000');
    expect(response.data.score_breakdown[0].score_item).toBe('environment');
  });

  it('returns current high-priority signals in the documented envelope', async () => {
    const response = await wrapResponse(
      await signalController.getHighPriority({
        symbol: 'BTCUSDT',
      }),
    );

    expect(response.code).toBe(0);
    expect(response.data[0].signal_uuid).toBe('sig_btc_20260408_009');
    expect(response.data[0].final_score).toBe('82.0000');
  });

  it('returns trade execution preview in the documented envelope', async () => {
    const response = await wrapResponse(
      await tradeController.preview({
        signal_uuid: 'sig_btc_20260408_001',
      }),
    );

    expect(response.code).toBe(0);
    expect(response.data.execution_mode).toBe('manual_confirm');
    expect(response.data.can_execute).toBe(true);
    expect(response.data.recommended_position_hint).toBe('light');
  });

  it('returns recalculation summary in the documented envelope', async () => {
    const response = await wrapResponse(
      await signalController.recalculate({
        symbol: 'BTCUSDT',
      }),
    );

    expect(response.code).toBe(0);
    expect(response.data.job_id).toBe('job_btcusdt');
    expect(response.data.status).toBe('queued');
  });

  it('returns skip summary in the documented envelope', async () => {
    const response = await wrapResponse(
      await signalController.skip('sig_btc_20260408_001'),
    );

    expect(response.code).toBe(0);
    expect(response.data.signal_uuid).toBe('sig_btc_20260408_001');
    expect(response.data.signal_status).toBe('user_skipped');
  });

  it('returns job status in the documented envelope', async () => {
    const response = await wrapResponse(await jobsController.getById('job_btcusdt'));

    expect(response.code).toBe(0);
    expect(response.data.job_id).toBe('job_btcusdt');
    expect(response.data.status).toBe('success');
    expect(response.data.started_at).toBe('2026-04-08T12:00:00.000Z');
  });

  it('returns llm run list in the documented envelope', async () => {
    const response = await wrapResponse(
      await llmController.list({
        task_type: 'signal_judge',
        status: 'success',
        page: 1,
        page_size: 20,
      }),
    );

    expect(response.code).toBe(0);
    expect(response.data.pagination.total).toBe(1);
    expect(response.data.list[0].run_uuid).toBe('llm_run_001');
  });

  it('returns llm run detail in the documented envelope', async () => {
    const response = await wrapResponse(await llmController.getByRunUuid('llm_run_001'));

    expect(response.code).toBe(0);
    expect(response.data.run_uuid).toBe('llm_run_001');
    expect(response.data.input_payload).toEqual({ symbol: 'BTCUSDT' });
    expect(response.data.output_payload).toEqual({ judge_label: 'cautious' });
  });

  it('returns trade creation data in the documented envelope', async () => {
    const response = await wrapResponse(
      await tradeController.create({
        signal_uuid: 'sig_btc_20260408_001',
        symbol: 'BTCUSDT',
        direction: 'long',
        entered_at: '2026-04-08T12:05:00.000Z',
        entry_price: '84310',
        stop_loss: '83980',
        take_profit: '84850',
        followed_plan: true,
        execution_notes: '按计划进场',
      }),
    );

    expect(response.code).toBe(0);
    expect(response.data.trade_uuid).toBe('trade_001');
    expect(response.data.signal_uuid).toBe('sig_btc_20260408_001');
  });

  it('returns trade list data in the documented envelope', async () => {
    const response = await wrapResponse(
      await tradeController.list({
        symbol: 'BTCUSDT',
        result_label: 'tp_hit',
        page: 1,
        page_size: 20,
      }),
    );

    expect(response.code).toBe(0);
    expect(response.data.pagination.total).toBe(1);
    expect(response.data.list[0].trade_uuid).toBe('trade_001');
  });

  it('returns trade detail in the documented envelope', async () => {
    const response = await wrapResponse(await tradeController.getByUuid('trade_001'));

    expect(response.code).toBe(0);
    expect(response.data.result_label).toBe('tp_hit');
    expect(response.data.pnl_percent).toBe('0.6500');
  });

  it('returns trade update data in the documented envelope', async () => {
    const response = await wrapResponse(
      await tradeController.update('trade_001', {
        exited_at: '2026-04-08T14:20:00.000Z',
        exit_price: '84860',
        result_label: 'tp_hit',
        pnl_amount: '550',
        pnl_percent: '0.65',
        rr_realized: '1.9',
      }),
    );

    expect(response.code).toBe(0);
    expect(response.data.trade_uuid).toBe('trade_001');
    expect(response.data.result_label).toBe('tp_hit');
  });

  it('returns trade review enqueue data in the documented envelope', async () => {
    const response = await wrapResponse(
      await reviewController.triggerTradeReview({
        trade_uuid: 'trade_001',
      }),
    );

    expect(response.code).toBe(0);
    expect(response.data.job_id).toBe('trade-review:11');
    expect(response.data.status).toBe('queued');
  });

  it('returns trade review detail in the documented envelope', async () => {
    const response = await wrapResponse(await reviewController.getTradeReview('trade_001'));

    expect(response.code).toBe(0);
    expect(response.data.trade_uuid).toBe('trade_001');
    expect(response.data.execution_quality).toBe('good');
    expect(response.data.review_summary).toContain('盈利');
  });

  it('returns period review detail in the documented envelope', async () => {
    const response = await wrapResponse(
      await reviewController.getPeriodReview({
        type: 'weekly',
        start: '2026-04-07T00:00:00.000Z',
        end: '2026-04-13T23:59:59.000Z',
      }),
    );

    expect(response.code).toBe(0);
    expect(response.data.review_type).toBe('weekly');
    expect(response.data.total_trades).toBe(4);
    expect(response.data.summary.overview).toContain('本周');
  });

  it('returns knowledge list in the documented envelope', async () => {
    const response = await wrapResponse(await knowledgeController.list({ page: 1 }));

    expect(response.code).toBe(0);
    expect(response.data.list).toHaveLength(1);
    expect(response.data.list[0].knowledge_type).toBe('success_pattern');
  });

  it('returns knowledge detail in the documented envelope', async () => {
    const response = await wrapResponse(await knowledgeController.getById('1'));

    expect(response.code).toBe(0);
    expect(response.data.title).toContain('趋势回踩');
    expect(response.data.setup_type).toBe('trend_pullback');
  });

  it('returns current settings in the documented envelope', async () => {
    const response = await wrapResponse(await settingController.getSettings());

    expect(response.code).toBe(0);
    expect(response.data.min_rr).toBe(1.5);
    expect(response.data.telegram_enabled).toBe(true);
  });

  it('returns updated settings in the documented envelope', async () => {
    const response = await wrapResponse(
      await settingController.updateSettings({
        min_rr: 1.8,
        score_threshold_push: 68,
        signal_expire_hours: 6,
        telegram_enabled: false,
        llm_enabled: true,
        llm_primary_model: 'gpt-4.1',
        llm_backup_model: 'gpt-4.1-mini',
      }),
    );

    expect(response.code).toBe(0);
    expect(response.data.min_rr).toBe(1.8);
    expect(response.data.telegram_enabled).toBe(false);
  });

  it('returns latest market summary in the documented envelope', async () => {
    const response = await wrapResponse(
      await analysisController.getLatestSummary({
        symbol: 'BTCUSDT',
      }),
    );

    expect(response.code).toBe(0);
    expect(response.data.tradable_summary).toBe('tradable');
    expect(response.data.summary_short).toContain('BTCUSDT');
  });

  it('returns dashboard system status in the documented envelope', async () => {
    const response = await wrapResponse(await analysisController.getDashboardStatus());

    expect(response.code).toBe(0);
    expect(response.data.data_source.status).toBe('normal');
    expect(response.data.llm.status).toBe('degraded');
  });

  it('surfaces downstream recalculation failures', async () => {
    const failingSignalService = {
      list: async () => ({
        list: [],
        pagination: {
          page: 1,
          page_size: 20,
          total: 0,
        },
      }),
      recalculate: async () => {
        throw new InternalServerErrorException('analysis unavailable');
      },
    };

    const moduleRef = await Test.createTestingModule({
      controllers: [SignalController],
      providers: [
        {
          provide: SignalService,
          useValue: failingSignalService,
        },
      ],
    }).compile();

    const failingController = moduleRef.get(SignalController);

    await expect(
      failingController.recalculate({
        symbol: 'BTCUSDT',
      }),
    ).rejects.toThrow('analysis unavailable');
  });
});
