import {
  HttpException,
  HttpStatus,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { randomUUID } from 'crypto';
import { IsNull, Repository } from 'typeorm';

import {
  ChatConversationMessage,
  ChatToolCall,
  ChatToolExecutionResult,
  LlmService,
} from '../llm/llm.service';
import { ChatContextBuilderService } from './chat-context-builder.service';
import { ChatMessageListQueryDto } from './dto/chat-message-list-query.dto';
import { ChatSessionListQueryDto } from './dto/chat-session-list-query.dto';
import { SendChatMessageDto } from './dto/send-chat-message.dto';
import {
  ChatMessageDto,
} from './dto/chat-message.dto';
import { ChatMessageEntity, ChatToolCallEntityPayload } from './entities/chat-message.entity';
import { ChatSessionEntity } from './entities/chat-session.entity';
import { MdSkillLoaderService } from './md-skill-loader.service';
import { MdSkillMatcherService } from './md-skill-matcher.service';
import { ChatToolExecutorService } from './chat-tool-executor.service';
import { ChatToolRegistryService } from './chat-tool-registry.service';

export interface SendChatMessageResult {
  session_id: string;
  message_id: string;
  reply: string;
  tools_called: string[];
  md_skills_used: string[];
  md_refs_loaded: string[];
  data_timestamp: string | null;
  idempotent_replay?: boolean;
}

export interface ChatStreamCallbacks {
  onSessionCreated?: (data: { session_id: string }) => void;
  onSessionUpdated?: (data: { session_id: string; title: string | null }) => void;
  onSkillLoaded?: (data: { skill_name: string; refs: string[] }) => void;
  onToolCall?: (data: { tool_name: string; arguments: Record<string, unknown> }) => void;
  onToolResult?: (data: {
    tool_name: string;
    status: 'success' | 'error';
    latency_ms: number;
    summary: string;
  }) => void;
  onToken?: (data: { content: string }) => void;
  onDone?: (data: {
    message_id: string;
    tools_called: string[];
    usage: { token_in: number; token_out: number };
    idempotent_replay?: boolean;
  }) => void;
  onError?: (data: { code: string; message: string; partial_content?: string }) => void;
  onReplayedMessage?: (data: {
    message_id: string;
    reply: string;
    tools_called: string[];
    idempotent_replay: true;
  }) => void;
}

interface ExecutionContext {
  session: ChatSessionEntity;
  assistantMessage: ChatMessageEntity;
  idempotentReplay: boolean;
}

@Injectable()
export class ChatService {
  private readonly sessionLocks = new Set<string>();

  constructor(
    @InjectRepository(ChatSessionEntity)
    private readonly sessionRepository: Repository<ChatSessionEntity>,
    @InjectRepository(ChatMessageEntity)
    private readonly messageRepository: Repository<ChatMessageEntity>,
    private readonly chatContextBuilder: ChatContextBuilderService,
    private readonly skillMatcher: MdSkillMatcherService,
    private readonly skillLoader: MdSkillLoaderService,
    private readonly toolRegistry: ChatToolRegistryService,
    private readonly toolExecutor: ChatToolExecutorService,
    private readonly llmService: LlmService,
  ) {}

  async sendMessage(payload: SendChatMessageDto): Promise<SendChatMessageResult> {
    const result = await this.executeMessage(payload);

    return {
      session_id: result.session.session_id,
      message_id: result.assistantMessage.message_id,
      reply: result.assistantMessage.content ?? '',
      tools_called: result.assistantMessage.tools_called ?? [],
      md_skills_used: result.assistantMessage.md_skills_used ?? [],
      md_refs_loaded: result.assistantMessage.md_refs_loaded ?? [],
      data_timestamp: this.readDataTimestamp(result.assistantMessage),
      idempotent_replay: result.idempotentReplay || undefined,
    };
  }

  async streamMessage(
    payload: SendChatMessageDto,
    callbacks: ChatStreamCallbacks,
  ): Promise<SendChatMessageResult> {
    const replay = await this.findReplay(payload.client_message_id);
    if (replay) {
      callbacks.onSessionCreated?.({ session_id: replay.session_id });
      callbacks.onReplayedMessage?.({
        message_id: replay.message_id,
        reply: replay.content ?? '',
        tools_called: replay.tools_called ?? [],
        idempotent_replay: true,
      });
      callbacks.onDone?.({
        message_id: replay.message_id,
        tools_called: replay.tools_called ?? [],
        usage: {
          token_in: replay.token_in ?? 0,
          token_out: replay.token_out ?? 0,
        },
        idempotent_replay: true,
      });

      return {
        session_id: replay.session_id,
        message_id: replay.message_id,
        reply: replay.content ?? '',
        tools_called: replay.tools_called ?? [],
        md_skills_used: replay.md_skills_used ?? [],
        md_refs_loaded: replay.md_refs_loaded ?? [],
        data_timestamp: this.readDataTimestamp(replay),
        idempotent_replay: true,
      };
    }

    const result = await this.executeMessage(payload, callbacks);
    callbacks.onDone?.({
      message_id: result.assistantMessage.message_id,
      tools_called: result.assistantMessage.tools_called ?? [],
      usage: {
        token_in: result.assistantMessage.token_in ?? 0,
        token_out: result.assistantMessage.token_out ?? 0,
      },
    });

    return {
      session_id: result.session.session_id,
      message_id: result.assistantMessage.message_id,
      reply: result.assistantMessage.content ?? '',
      tools_called: result.assistantMessage.tools_called ?? [],
      md_skills_used: result.assistantMessage.md_skills_used ?? [],
      md_refs_loaded: result.assistantMessage.md_refs_loaded ?? [],
      data_timestamp: this.readDataTimestamp(result.assistantMessage),
    };
  }

  async listSessions(query: ChatSessionListQueryDto) {
    const page = query.page ?? 1;
    const pageSize = query.page_size ?? 20;
    const qb = this.sessionRepository
      .createQueryBuilder('session')
      .where('session.deleted_at IS NULL');

    if (query.symbol) {
      qb.andWhere('session.default_symbol = :symbol', { symbol: query.symbol });
    }

    qb.orderBy('session.updated_at', 'DESC').skip((page - 1) * pageSize).take(pageSize);
    const [list, total] = await qb.getManyAndCount();

    return {
      list: list.map((item) => ({
        session_id: item.session_id,
        default_symbol: item.default_symbol,
        title: item.title,
        message_count: item.message_count,
        last_message_at: item.last_message_at?.toISOString() ?? null,
        updated_at: item.updated_at.toISOString(),
      })),
      pagination: {
        page,
        page_size: pageSize,
        total,
      },
    };
  }

  async listMessages(sessionId: string, query: ChatMessageListQueryDto) {
    await this.requireActiveSession(sessionId);
    const cursor = query.cursor
      ? await this.messageRepository.findOne({ where: { message_id: query.cursor } })
      : null;
    const qb = this.messageRepository
      .createQueryBuilder('message')
      .where('message.session_id = :sessionId', { sessionId });

    if (cursor) {
      if (query.direction === 'after') {
        qb.andWhere('message.created_at > :cursorCreatedAt', {
          cursorCreatedAt: cursor.created_at.toISOString(),
        });
      } else {
        qb.andWhere('message.created_at < :cursorCreatedAt', {
          cursorCreatedAt: cursor.created_at.toISOString(),
        });
      }
    }

    qb.orderBy('message.created_at', query.direction === 'after' ? 'ASC' : 'DESC').take(
      query.limit ?? 20,
    );

    const rows = await qb.getMany();
    const list = query.direction === 'after' ? rows : [...rows].reverse();

    return {
      list: list.map((item) => this.toMessageDto(item)),
      next_cursor: list[0]?.message_id ?? null,
    };
  }

  async deleteSession(sessionId: string) {
    const session = await this.requireActiveSession(sessionId);
    session.deleted_at = new Date();
    await this.sessionRepository.save(session);

    return {
      session_id: sessionId,
      deleted: true,
    };
  }

  async getCapabilities() {
    const skills = await this.skillLoader.listSkillMetadata();

    return {
      tools: this.toolRegistry.definitions(),
      skills: skills.map((item) => ({
        name: item.name,
        display_name: item.display_name,
        references: Object.keys(item.references),
      })),
    };
  }

  private async executeMessage(
    payload: SendChatMessageDto,
    callbacks?: ChatStreamCallbacks,
  ): Promise<ExecutionContext> {
    const replay = await this.findReplay(payload.client_message_id);

    if (replay) {
      const session = await this.requireActiveSession(replay.session_id);
      return {
        session,
        assistantMessage: replay,
        idempotentReplay: true,
      };
    }

    const session = await this.ensureSession(payload.session_id, payload.symbol);
    callbacks?.onSessionCreated?.({ session_id: session.session_id });

    return this.withSessionLock(session.session_id, async () => {
      const history = await this.loadConversationHistory(session.session_id);
      const userMessage = await this.storeUserMessage(session.session_id, payload.message, payload.client_message_id);
      const matchedSkill = await this.skillMatcher.match(payload.message);
      const loadedSkill = matchedSkill.skill_name
        ? await this.skillLoader.loadSkill(matchedSkill.skill_name, matchedSkill.refs)
        : null;

      if (matchedSkill.skill_name) {
        callbacks?.onSkillLoaded?.({
          skill_name: matchedSkill.skill_name,
          refs: matchedSkill.refs,
        });
      }

      const context = await this.chatContextBuilder.build({
        defaultSymbol: payload.symbol ?? session.default_symbol,
        currentMessage: payload.message,
        history,
        tools: this.toolRegistry.definitions(),
        skill: loadedSkill
          ? {
              name: loadedSkill.skill.name,
              content: loadedSkill.skill.content,
            }
          : null,
        references:
          loadedSkill?.references.map((item) => ({
            name: item.name,
            content: item.content,
          })) ?? [],
      });

      const llmResult =
        callbacks?.onToken
          ? await this.llmService.chatWithToolsStream({
              messages: context.messages,
              tools: context.tools,
              defaultSymbol: payload.symbol ?? session.default_symbol,
              relatedEntityId: session.session_id,
              toolRunner: (toolCalls) => this.runToolCalls(toolCalls, callbacks),
              onToken: (token) => callbacks.onToken?.({ content: token }),
            })
          : await this.llmService.chatWithTools({
              messages: context.messages,
              tools: context.tools,
              defaultSymbol: payload.symbol ?? session.default_symbol,
              relatedEntityId: session.session_id,
              toolRunner: (toolCalls) => this.runToolCalls(toolCalls, callbacks),
            });

      const assistantMessage = await this.storeAssistantMessage({
        sessionId: session.session_id,
        content: llmResult.message.content ?? '',
        toolCalls: llmResult.toolCallHistory.map((item) => ({
          id: item.id,
          name: item.function.name,
          arguments: this.safeParseArguments(item.function.arguments),
        })),
        toolsCalled: llmResult.toolCallHistory.map((item) => item.function.name),
        skillsUsed: loadedSkill ? [loadedSkill.skill.name] : [],
        refsLoaded: loadedSkill?.references.map((item) => item.name) ?? [],
        requestClientMessageId: payload.client_message_id,
        tokenIn: llmResult.usage.tokenIn,
        tokenOut: llmResult.usage.tokenOut,
        latencyMs: llmResult.latencyMs,
        llmRunId: llmResult.runUuid,
      });

      session.message_count += 2;
      session.last_message_at = assistantMessage.created_at;
      session.updated_at = new Date();
      if (!session.title) {
        session.title = this.buildTitle(payload.message);
        callbacks?.onSessionUpdated?.({
          session_id: session.session_id,
          title: session.title,
        });
      }
      if (payload.symbol) {
        session.default_symbol = payload.symbol;
      }
      await this.sessionRepository.save(session);

      void userMessage;
      return {
        session,
        assistantMessage,
        idempotentReplay: false,
      };
    });
  }

  private async runToolCalls(
    toolCalls: ChatToolCall[],
    callbacks?: ChatStreamCallbacks,
  ): Promise<ChatToolExecutionResult[]> {
    const results: ChatToolExecutionResult[] = [];

    for (const toolCall of toolCalls) {
      const args = this.safeParseArguments(toolCall.function.arguments);
      callbacks?.onToolCall?.({
        tool_name: toolCall.function.name,
        arguments: args,
      });
      const startedAt = Date.now();
      const result = await this.toolExecutor.executeOne(toolCall.function.name, args);
      const executionResult: ChatToolExecutionResult = {
        toolCallId: toolCall.id,
        toolName: toolCall.function.name,
        args,
        success: result.success,
        result: result.data ?? null,
        snapshot_time: result.snapshot_time ?? null,
        error: result.error ?? null,
      };
      callbacks?.onToolResult?.({
        tool_name: toolCall.function.name,
        status: result.success ? 'success' : 'error',
        latency_ms: Date.now() - startedAt,
        summary: result.success
          ? this.summarizeToolResult(result.data)
          : result.error ?? '工具执行失败',
      });
      results.push(executionResult);
    }

    return results;
  }

  private summarizeToolResult(data: unknown): string {
    if (Array.isArray(data)) {
      return `返回 ${data.length} 条记录`;
    }

    if (data && typeof data === 'object') {
      const keys = Object.keys(data as Record<string, unknown>);
      return `返回字段：${keys.slice(0, 4).join('、')}`;
    }

    return '工具执行完成';
  }

  private async ensureSession(
    sessionId?: string,
    symbol?: 'BTCUSDT' | 'ETHUSDT',
  ): Promise<ChatSessionEntity> {
    if (sessionId) {
      return this.requireActiveSession(sessionId);
    }

    const session = this.sessionRepository.create({
      session_id: `sess_${randomUUID().replace(/-/g, '').slice(0, 24)}`,
      default_symbol: symbol ?? 'BTCUSDT',
      title: null,
      message_count: 0,
      last_message_at: null,
      deleted_at: null,
    });

    return this.sessionRepository.save(session);
  }

  private async requireActiveSession(sessionId: string): Promise<ChatSessionEntity> {
    const session = await this.sessionRepository.findOne({
      where: {
        session_id: sessionId,
        deleted_at: IsNull(),
      },
    });

    if (!session) {
      throw new NotFoundException('chat session not found');
    }

    return session;
  }

  private async loadConversationHistory(sessionId: string): Promise<ChatConversationMessage[]> {
    const rows = await this.messageRepository.find({
      where: { session_id: sessionId },
      order: { created_at: 'DESC' },
      take: 10,
    });

    return rows.reverse().map((item) => ({
      role: item.role,
      content: item.content,
    }));
  }

  private async storeUserMessage(
    sessionId: string,
    content: string,
    clientMessageId: string,
  ): Promise<ChatMessageEntity> {
    const entity = this.messageRepository.create({
      session_id: sessionId,
      message_id: `msg_${randomUUID().replace(/-/g, '').slice(0, 24)}`,
      client_message_id: clientMessageId,
      role: 'user',
      content,
      tool_calls: null,
      tool_call_id: null,
      tools_called: null,
      md_skills_used: null,
      md_refs_loaded: null,
      llm_run_id: null,
      token_in: null,
      token_out: null,
      latency_ms: null,
      metadata: null,
    });

    return this.messageRepository.save(entity);
  }

  private async storeAssistantMessage(input: {
    sessionId: string;
    content: string;
    toolCalls: ChatToolCallEntityPayload[];
    toolsCalled: string[];
    skillsUsed: string[];
    refsLoaded: string[];
    requestClientMessageId: string;
    tokenIn: number;
    tokenOut: number;
    latencyMs: number;
    llmRunId: string | null;
  }): Promise<ChatMessageEntity> {
    const entity = this.messageRepository.create({
      session_id: input.sessionId,
      message_id: `msg_${randomUUID().replace(/-/g, '').slice(0, 24)}`,
      client_message_id: null,
      role: 'assistant',
      content: input.content,
      tool_calls: input.toolCalls,
      tool_call_id: null,
      tools_called: input.toolsCalled,
      md_skills_used: input.skillsUsed,
      md_refs_loaded: input.refsLoaded,
      llm_run_id: input.llmRunId,
      token_in: input.tokenIn,
      token_out: input.tokenOut,
      latency_ms: input.latencyMs,
      metadata: {
        request_client_message_id: input.requestClientMessageId,
        data_timestamp: this.extractDataTimestampFromToolCalls(input.toolCalls),
      },
    });

    return this.messageRepository.save(entity);
  }

  private extractDataTimestampFromToolCalls(
    toolCalls: ChatToolCallEntityPayload[],
  ): string | null {
    return toolCalls.find((item) => item.snapshot_time)?.snapshot_time ?? null;
  }

  private readDataTimestamp(message: ChatMessageEntity): string | null {
    if (!message.metadata || typeof message.metadata !== 'object') {
      return null;
    }

    const value = message.metadata.data_timestamp;
    return typeof value === 'string' ? value : null;
  }

  private buildTitle(message: string): string {
    const normalized = message.trim().replace(/\s+/g, ' ');
    return normalized.length <= 24 ? normalized : `${normalized.slice(0, 24)}...`;
  }

  private async findReplay(clientMessageId: string): Promise<ChatMessageEntity | null> {
    const userMessage = await this.messageRepository.findOne({
      where: {
        client_message_id: clientMessageId,
      },
      order: {
        created_at: 'ASC',
      },
    });

    if (!userMessage) {
      return null;
    }

    const assistantMessages = await this.messageRepository.find({
      where: {
        session_id: userMessage.session_id,
        role: 'assistant',
      },
      order: {
        created_at: 'ASC',
      },
    });

    return (
      assistantMessages.find(
        (item) =>
          item.created_at >= userMessage.created_at &&
          item.metadata?.request_client_message_id === clientMessageId,
      ) ?? null
    );
  }

  private async withSessionLock<T>(sessionId: string, action: () => Promise<T>): Promise<T> {
    if (this.sessionLocks.has(sessionId)) {
      throw new HttpException('chat session is busy', HttpStatus.TOO_MANY_REQUESTS);
    }

    this.sessionLocks.add(sessionId);

    try {
      return await action();
    } finally {
      this.sessionLocks.delete(sessionId);
    }
  }

  private toMessageDto(item: ChatMessageEntity): ChatMessageDto {
    return {
      message_id: item.message_id,
      client_message_id: item.client_message_id,
      role: item.role,
      content: item.content,
      tool_calls: item.tool_calls,
      tools_called: item.tools_called ?? [],
      md_skills_used: item.md_skills_used ?? [],
      md_refs_loaded: item.md_refs_loaded ?? [],
      created_at: item.created_at.toISOString(),
      metadata: item.metadata,
    };
  }

  private safeParseArguments(value: string): Record<string, unknown> {
    try {
      const parsed = JSON.parse(value) as unknown;
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
        ? (parsed as Record<string, unknown>)
        : {};
    } catch {
      return {};
    }
  }
}
