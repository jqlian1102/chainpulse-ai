import { Injectable } from '@nestjs/common';

import { AnalysisService } from '../../analysis/analysis.service';
import { BaseChatTool, ChatToolResult } from './base-chat-tool';

@Injectable()
export class GetEnvironmentTool extends BaseChatTool {
  readonly name = 'get_environment';
  readonly description =
    '获取指定标的的环境快照，包含环境标签、多周期 context、风险等级和是否允许交易。';
  readonly parameters = {
    type: 'object',
    properties: {
      symbol: {
        type: 'string',
        enum: ['BTCUSDT', 'ETHUSDT'],
        description: '交易对符号',
      },
    },
  };

  constructor(private readonly analysisService: AnalysisService) {
    super();
  }

  async execute(args: Record<string, unknown>): Promise<ChatToolResult> {
    const symbol = this.readSymbol(args);
    const environment = await this.analysisService.getLatestEnvironment({ symbol });

    return {
      success: true,
      data: {
        symbol,
        snapshot_time: environment.snapshot_time.toISOString(),
        environment_label: environment.environment_label,
        environment_confidence: environment.environment_confidence,
        strategy_bias: environment.strategy_bias,
        trade_permission: environment.trade_permission,
        no_trade_reason: environment.no_trade_reason,
        context_4h: environment.context_4h,
        context_1h: environment.context_1h,
        context_15m: environment.context_15m,
        context_5m: environment.context_5m,
        alignment_status: environment.alignment_status,
        risk_level: environment.risk_level,
      },
      snapshot_time: environment.snapshot_time.toISOString(),
    };
  }

  private readSymbol(args: Record<string, unknown>): 'BTCUSDT' | 'ETHUSDT' {
    return args.symbol === 'ETHUSDT' ? 'ETHUSDT' : 'BTCUSDT';
  }
}
