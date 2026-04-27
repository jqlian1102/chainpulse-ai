import { Injectable } from '@nestjs/common';

import { AnalysisService } from '../../analysis/analysis.service';
import { BaseChatTool, ChatToolResult } from './base-chat-tool';

@Injectable()
export class GetStructureTool extends BaseChatTool {
  readonly name = 'get_structure';
  readonly description = '获取指定标的与周期的结构快照，包含支撑阻力、突破状态与结构健康度。';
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
        : '15m';
    const structure = await this.analysisService.getLatestStructure({ symbol, timeframe });

    return {
      success: true,
      data: {
        symbol,
        timeframe,
        snapshot_time: structure.snapshot_time.toISOString(),
        structure_label: structure.structure_label,
        recent_high: structure.recent_high,
        recent_low: structure.recent_low,
        breakout_status: structure.breakout_status,
        fake_break_status: structure.fake_break_status,
        structure_health: structure.structure_health,
        support_zone_low: structure.support_zone_low,
        support_zone_high: structure.support_zone_high,
        resistance_zone_low: structure.resistance_zone_low,
        resistance_zone_high: structure.resistance_zone_high,
        distance_to_support: structure.distance_to_support,
        distance_to_resistance: structure.distance_to_resistance,
      },
      snapshot_time: structure.snapshot_time.toISOString(),
    };
  }
}
