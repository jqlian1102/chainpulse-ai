import { Injectable } from '@nestjs/common';

import { MarketService } from '../../market/market.service';
import { BaseChatTool, ChatToolResult } from './base-chat-tool';

@Injectable()
export class GetCandlesTool extends BaseChatTool {
  readonly name = 'get_candles';
  readonly description = '获取指定标的与周期的 K 线数组，用于走势、量价和结构分析。';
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
        default: '15m',
      },
      limit: {
        type: 'number',
        default: 20,
        maximum: 100,
      },
    },
    required: ['timeframe'],
  };

  constructor(private readonly marketService: MarketService) {
    super();
  }

  async execute(args: Record<string, unknown>): Promise<ChatToolResult> {
    const symbol = args.symbol === 'ETHUSDT' ? 'ETHUSDT' : 'BTCUSDT';
    const timeframe =
      typeof args.timeframe === 'string' && ['4h', '1h', '15m', '5m'].includes(args.timeframe)
        ? args.timeframe
        : '15m';
    const requestedLimit = typeof args.limit === 'number' ? args.limit : Number(args.limit ?? 20);
    const limit = Number.isFinite(requestedLimit)
      ? Math.max(1, Math.min(100, Math.trunc(requestedLimit)))
      : 20;

    const candles = await this.marketService.listCandles({ symbol, timeframe, limit });

    return {
      success: true,
      data: candles.map((item) => ({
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
      snapshot_time: candles[0]?.candle_time?.toISOString() ?? null,
    };
  }
}
