import { Injectable } from '@nestjs/common';

import { AnalysisService } from '../../analysis/analysis.service';
import { SignalService } from '../../signal/signal.service';
import { BaseChatTool, ChatToolResult } from './base-chat-tool';

@Injectable()
export class GetMarketOverviewTool extends BaseChatTool {
  readonly name = 'get_market_overview';
  readonly description =
    '获取单标的行情概览，包含最新价格、环境、关键支撑阻力、交易许可和信号数量。';
  readonly parameters = {
    type: 'object',
    properties: {
      symbol: {
        type: 'string',
        enum: ['BTCUSDT', 'ETHUSDT'],
      },
    },
  };

  constructor(
    private readonly analysisService: AnalysisService,
    private readonly signalService: SignalService,
  ) {
    super();
  }

  async execute(args: Record<string, unknown>): Promise<ChatToolResult> {
    const symbol = args.symbol === 'ETHUSDT' ? 'ETHUSDT' : 'BTCUSDT';
    const [environment, structure, priceSnapshot, activeSignals, highPrioritySignals] =
      await Promise.all([
        this.analysisService.getLatestEnvironment({ symbol }),
        this.analysisService.getLatestStructure({ symbol, timeframe: '15m' }),
        this.analysisService.getLatestPriceSnapshot(symbol),
        this.signalService.list({
          page: 1,
          page_size: 5,
          symbol,
          status: 'scored,judged,pushed,watching,triggered',
        }),
        this.signalService.getHighPriority({ symbol }),
      ]);

    return {
      success: true,
      data: {
        symbol,
        latest_price: priceSnapshot.price,
        snapshot_time: priceSnapshot.time ?? environment.snapshot_time.toISOString(),
        environment_label: environment.environment_label,
        environment_confidence: environment.environment_confidence,
        trade_permission: environment.trade_permission,
        no_trade_reason: environment.no_trade_reason,
        risk_level: environment.risk_level,
        strategy_bias: environment.strategy_bias,
        context_4h: environment.context_4h,
        context_1h: environment.context_1h,
        context_15m: environment.context_15m,
        context_5m: environment.context_5m,
        alignment_status: environment.alignment_status,
        support_zones: [structure.support_zone_low, structure.support_zone_high].filter(Boolean),
        resistance_zones: [structure.resistance_zone_low, structure.resistance_zone_high].filter(
          Boolean,
        ),
        active_signal_count: activeSignals.pagination.total,
        high_priority_signal_count: highPrioritySignals.length,
      },
      snapshot_time: priceSnapshot.time ?? environment.snapshot_time.toISOString(),
    };
  }
}
