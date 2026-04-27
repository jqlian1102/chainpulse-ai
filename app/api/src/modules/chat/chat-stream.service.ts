import { Injectable } from '@nestjs/common';
import type { Response } from 'express';

import { StreamChatMessageDto } from './dto/stream-chat-message.dto';
import { ChatService } from './chat.service';

@Injectable()
export class ChatStreamService {
  constructor(private readonly chatService: ChatService) {}

  async handle(res: Response, payload: StreamChatMessageDto): Promise<void> {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    const heartbeat = setInterval(() => {
      this.writeEvent(res, 'heartbeat', {});
    }, 15_000);

    try {
      await this.chatService.streamMessage(payload, {
        onSessionCreated: (data) => this.writeEvent(res, 'session_created', data),
        onSessionUpdated: (data) => this.writeEvent(res, 'session_updated', data),
        onSkillLoaded: (data) => this.writeEvent(res, 'md_skill_loaded', data),
        onToolCall: (data) => this.writeEvent(res, 'tool_call', data),
        onToolResult: (data) => this.writeEvent(res, 'tool_result', data),
        onToken: (data) => this.writeEvent(res, 'token', data),
        onReplayedMessage: (data) => this.writeEvent(res, 'replayed_message', data),
        onDone: (data) => this.writeEvent(res, 'done', data),
      });
    } catch (error) {
      this.writeEvent(res, 'error', {
        code: 'CHAT_STREAM_FAILED',
        message: error instanceof Error ? error.message : 'chat stream failed',
      });
    } finally {
      clearInterval(heartbeat);
      res.end();
    }
  }

  private writeEvent(res: Response, event: string, data: unknown): void {
    res.write(`event: ${event}\n`);
    res.write(`data: ${JSON.stringify(data)}\n\n`);
  }
}
