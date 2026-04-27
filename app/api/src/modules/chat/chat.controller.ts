import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Query,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';

import { ChatThrottleGuard } from '../../common/guards/chat-throttle.guard';
import { ChatMessageListQueryDto } from './dto/chat-message-list-query.dto';
import { ChatSessionListQueryDto } from './dto/chat-session-list-query.dto';
import { SendChatMessageDto } from './dto/send-chat-message.dto';
import { StreamChatMessageDto } from './dto/stream-chat-message.dto';
import { ChatService } from './chat.service';
import { ChatStreamService } from './chat-stream.service';

@Controller('chat')
export class ChatController {
  constructor(
    private readonly chatService: ChatService,
    private readonly chatStreamService: ChatStreamService,
  ) {}

  @Post('message')
  @UseGuards(ChatThrottleGuard)
  async sendMessage(@Body() payload: SendChatMessageDto) {
    return this.chatService.sendMessage(payload);
  }

  @Post('stream')
  @UseGuards(ChatThrottleGuard)
  async streamMessage(@Res() res: Response, @Body() payload: StreamChatMessageDto): Promise<void> {
    await this.chatStreamService.handle(res, payload);
  }

  @Get('sessions')
  async listSessions(@Query() query: ChatSessionListQueryDto) {
    return this.chatService.listSessions(query);
  }

  @Get('sessions/:sessionId/messages')
  async listMessages(
    @Param('sessionId') sessionId: string,
    @Query() query: ChatMessageListQueryDto,
  ) {
    return this.chatService.listMessages(sessionId, query);
  }

  @Delete('sessions/:sessionId')
  async deleteSession(@Param('sessionId') sessionId: string) {
    return this.chatService.deleteSession(sessionId);
  }

  @Get('capabilities')
  async getCapabilities() {
    return this.chatService.getCapabilities();
  }
}
