import { Injectable } from '@nestjs/common';

import { AnalysisService } from '../../analysis/analysis.service';
import { BaseChatTool, ChatToolResult } from './base-chat-tool';

@Injectable()
export class GetIndicatorsTool extends BaseChatTool {
  readonly name = 'get_indicators';
  readonly description =
    '获取指定标的与周期的指标快照，包含 EMA、ATR、波动率分数和趋势斜率分数。';
  readonly parameters = {
    type: 'object',
    properties: {
      symbol: {
        type: 'string',
        enum: ['BTCUSDT', 'ETHUSDT'],
      },
      timeframe: {
        type: 'string',
        enum: ['4h', '1h', '15m', '5m'],
        default: '1h',
      },
    },
  };

  constructor(private readonly analysisService: AnalysisService) {
    super();
  }

  async execute(args: Record<string, unknown>): Promise<ChatToolResult> {
    const symbol = args.symbol === 'ETHUSDT' ? 'ETHUSDT' : 'BTCUSDT';
    const timeframe =
      typeof args.timeframe === 'string' && ['4h', '1h', '15m', '5m'].includes(args.timeframe)
        ? args.timeframe
        : '1h';
    const indicator = await this.analysisService.getLatestIndicators({ symbol, timeframe });

    return {
      success: true,
      data: {
        symbol,
        timeframe,
        snapshot_time: indicator.snapshot_time.toISOString(),
        ema7: indicator.ema7,
        ema21: indicator.ema21,
        ema55: indicator.ema55,
        ema100: indicator.ema100,
        ema200: indicator.ema200,
        atr: indicator.atr,
        volatility_score: indicator.volatility_score,
        trend_slope_score: indicator.trend_slope_score,
      },
      snapshot_time: indicator.snapshot_time.toISOString(),
    };
  }
}
