import { Injectable } from '@nestjs/common';

import { SignalService } from '../../signal/signal.service';
import { BaseChatTool, ChatToolResult } from './base-chat-tool';

@Injectable()
export class GetSignalsTool extends BaseChatTool {
  readonly name = 'get_signals';
  readonly description = '获取当前有效信号列表，可按标的、方向、状态和最低分数筛选。';
  readonly parameters = {
    type: 'object',
    properties: {
      symbol: {
        type: 'string',
        enum: ['BTCUSDT', 'ETHUSDT'],
      },
      direction: {
        type: 'string',
        enum: ['long', 'short'],
      },
      status: {
        type: 'string',
      },
      min_score: {
        type: 'number',
        default: 0,
      },
      limit: {
        type: 'number',
        default: 5,
        maximum: 20,
      },
    },
  };

  constructor(private readonly signalService: SignalService) {
    super();
  }

  async execute(args: Record<string, unknown>): Promise<ChatToolResult> {
    const requestedLimit = typeof args.limit === 'number' ? args.limit : Number(args.limit ?? 5);
    const limit = Number.isFinite(requestedLimit)
      ? Math.max(1, Math.min(20, Math.trunc(requestedLimit)))
      : 5;
    const result = await this.signalService.list({
      page: 1,
      page_size: limit,
      symbol: typeof args.symbol === 'string' ? args.symbol : undefined,
      direction: typeof args.direction === 'string' ? args.direction : undefined,
      status: typeof args.status === 'string' ? args.status : undefined,
      min_score:
        args.min_score === undefined || args.min_score === null
          ? undefined
          : String(args.min_score),
    });

    return {
      success: true,
      data: {
        list: result.list.map((item) => ({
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
        pagination: result.pagination,
      },
      snapshot_time: result.list[0]?.created_at?.toISOString() ?? null,
    };
  }
}
