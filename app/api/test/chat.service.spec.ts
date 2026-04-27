import { ChatService } from '../src/modules/chat/chat.service';
import { ChatContextBuilderService } from '../src/modules/chat/chat-context-builder.service';
import { MdSkillMatcherService } from '../src/modules/chat/md-skill-matcher.service';
import { MdSkillLoaderService } from '../src/modules/chat/md-skill-loader.service';
import { ChatToolRegistryService } from '../src/modules/chat/chat-tool-registry.service';
import { ChatToolExecutorService } from '../src/modules/chat/chat-tool-executor.service';
import { LlmService } from '../src/modules/llm/llm.service';

describe('ChatService', () => {
  interface CreateServiceOptions {
    matchedSkill?: { skill_name: string | null; refs: string[] };
    loadedSkill?: {
      skill: { name: string; content: string };
      references: Array<{ name: string; content: string; description: string | null }>;
    } | null;
  }

  function createRepositories() {
    const sessions: any[] = [];
    const messages: any[] = [];

    const sessionRepository = {
      create: jest.fn((payload: Record<string, unknown>) => payload),
      save: jest.fn(async (payload: Record<string, unknown>) => {
        const entity: any = {
          id: payload.id ?? String(sessions.length + 1),
          title: null,
          message_count: 0,
          last_message_at: null,
          deleted_at: null,
          created_at: payload.created_at ?? new Date(),
          updated_at: new Date(),
          ...payload,
        };
        const existingIndex = sessions.findIndex((item) => item.session_id === entity.session_id);
        if (existingIndex >= 0) {
          sessions[existingIndex] = entity;
        } else {
          sessions.push(entity);
        }
        return entity;
      }),
      findOne: jest.fn(async ({ where }: { where: Record<string, unknown> }) => {
        return (
          sessions.find((item) => {
            if (where.session_id && item.session_id !== where.session_id) {
              return false;
            }
            if ('deleted_at' in where && item.deleted_at !== null) {
              return false;
            }
            return true;
          }) ?? null
        );
      }),
      createQueryBuilder: jest.fn(() => ({
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        orderBy: jest.fn().mockReturnThis(),
        skip: jest.fn().mockReturnThis(),
        take: jest.fn().mockReturnThis(),
        getManyAndCount: jest.fn(async () => [sessions, sessions.length]),
      })),
    };

    const messageRepository = {
      create: jest.fn((payload: Record<string, unknown>) => payload),
      save: jest.fn(async (payload: Record<string, unknown>) => {
        const entity: any = {
          id: payload.id ?? String(messages.length + 1),
          created_at: payload.created_at ?? new Date(),
          ...payload,
        };
        messages.push(entity);
        return entity;
      }),
      findOne: jest.fn(async ({ where }: { where: Record<string, unknown> }) => {
        return (
          messages.find((item) => {
            if (where.client_message_id && item.client_message_id !== where.client_message_id) {
              return false;
            }
            if (where.message_id && item.message_id !== where.message_id) {
              return false;
            }
            return true;
          }) ?? null
        );
      }),
      find: jest.fn(async ({ where, order, take }: { where: Record<string, unknown>; order?: Record<string, 'ASC' | 'DESC'>; take?: number }) => {
        let rows = messages.filter((item) => {
          if (where.session_id && item.session_id !== where.session_id) {
            return false;
          }
          if (where.role && item.role !== where.role) {
            return false;
          }
          return true;
        });
        if (order?.created_at === 'DESC') {
          rows = [...rows].sort((left, right) =>
            (right.created_at as Date).getTime() - (left.created_at as Date).getTime(),
          );
        } else if (order?.created_at === 'ASC') {
          rows = [...rows].sort((left, right) =>
            (left.created_at as Date).getTime() - (right.created_at as Date).getTime(),
          );
        }
        return take ? rows.slice(0, take) : rows;
      }),
      createQueryBuilder: jest.fn(() => ({
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        orderBy: jest.fn().mockReturnThis(),
        take: jest.fn().mockReturnThis(),
        getMany: jest.fn(async () => messages),
      })),
    };

    return {
      sessionRepository,
      messageRepository,
      sessions,
      messages,
    };
  }

  function createService(options?: CreateServiceOptions) {
    const repositories = createRepositories();
    const llmService = {
      chatWithTools: jest.fn().mockResolvedValue({
        message: { role: 'assistant', content: '当前 BTC 偏多，但请注意风险。' },
        toolCallHistory: [],
        usage: { tokenIn: 12, tokenOut: 34 },
        latencyMs: 56,
        modelName: 'chat_fallback',
        runUuid: 'llm_chat_001',
      }),
      chatWithToolsStream: jest.fn(),
    };
    const chatContextBuilder = {
      build: jest.fn().mockResolvedValue({
        messages: [
          { role: 'system', content: 'system' },
          { role: 'user', content: 'BTC 现在什么情况？' },
        ],
        tools: [],
      }),
    };
    const skillMatcher = {
      match: jest
        .fn()
        .mockResolvedValue(options?.matchedSkill ?? { skill_name: null, refs: [] }),
    };
    const skillLoader = {
      loadSkill: jest.fn().mockResolvedValue(options?.loadedSkill ?? null),
      listSkillMetadata: jest.fn().mockResolvedValue([]),
    };
    const toolRegistry = {
      definitions: jest.fn().mockReturnValue([]),
    };
    const toolExecutor = {
      executeOne: jest.fn(),
    };

    const service = new ChatService(
      repositories.sessionRepository as never,
      repositories.messageRepository as never,
      chatContextBuilder as unknown as ChatContextBuilderService,
      skillMatcher as unknown as MdSkillMatcherService,
      skillLoader as unknown as MdSkillLoaderService,
      toolRegistry as unknown as ChatToolRegistryService,
      toolExecutor as unknown as ChatToolExecutorService,
      llmService as unknown as LlmService,
    );

    return {
      service,
      llmService,
      chatContextBuilder,
      skillMatcher,
      skillLoader,
      toolRegistry,
      ...repositories,
    };
  }

  it('creates a new session and stores assistant output', async () => {
    const { service, sessions, messages } = createService();

    const result = await service.sendMessage({
      client_message_id: 'cmsg_001',
      message: 'BTC 现在什么情况？',
      symbol: 'BTCUSDT',
    });

    expect(result.session_id).toBeTruthy();
    expect(result.reply).toContain('当前 BTC 偏多');
    expect(result.idempotent_replay).toBeUndefined();
    expect(sessions).toHaveLength(1);
    expect(messages).toHaveLength(2);
  });

  it('replays idempotently for the same client message id', async () => {
    const { service, llmService } = createService();

    const first = await service.sendMessage({
      client_message_id: 'cmsg_001',
      message: 'BTC 现在什么情况？',
      symbol: 'BTCUSDT',
    });
    const second = await service.sendMessage({
      client_message_id: 'cmsg_001',
      message: 'BTC 现在什么情况？',
      symbol: 'BTCUSDT',
    });

    expect(first.reply).toBe(second.reply);
    expect(second.idempotent_replay).toBe(true);
    expect(llmService.chatWithTools).toHaveBeenCalledTimes(1);
  });

  it('stores matched md skill and references in assistant message', async () => {
    const { service, messages, chatContextBuilder, skillLoader } = createService({
      matchedSkill: {
        skill_name: 'price-action-research',
        refs: ['concepts/trend-context', 'checklists/trend-analysis'],
      },
      loadedSkill: {
        skill: {
          name: 'price-action-research',
          content: 'skill-body',
        },
        references: [
          {
            name: 'concepts/trend-context',
            content: 'trend context',
            description: '趋势上下文概念',
          },
          {
            name: 'checklists/trend-analysis',
            content: 'trend checklist',
            description: '趋势分析清单',
          },
        ],
      },
    });

    const result = await service.sendMessage({
      client_message_id: 'cmsg_skill_001',
      message: '请用 price action 看趋势结构',
      symbol: 'BTCUSDT',
    });

    expect(skillLoader.loadSkill).toHaveBeenCalledWith('price-action-research', [
      'concepts/trend-context',
      'checklists/trend-analysis',
    ]);
    expect(chatContextBuilder.build).toHaveBeenCalledWith(
      expect.objectContaining({
        skill: expect.objectContaining({
          name: 'price-action-research',
        }),
        references: [
          expect.objectContaining({ name: 'concepts/trend-context' }),
          expect.objectContaining({ name: 'checklists/trend-analysis' }),
        ],
      }),
    );
    expect(result.md_skills_used).toEqual(['price-action-research']);
    expect(result.md_refs_loaded).toEqual([
      'concepts/trend-context',
      'checklists/trend-analysis',
    ]);

    const assistant = messages.find((item) => item.role === 'assistant');
    expect(assistant?.md_skills_used).toEqual(['price-action-research']);
    expect(assistant?.md_refs_loaded).toEqual([
      'concepts/trend-context',
      'checklists/trend-analysis',
    ]);
  });

  it('emits onSkillLoaded callback in stream mode when a skill is matched', async () => {
    const { service } = createService({
      matchedSkill: {
        skill_name: 'price-action-research',
        refs: ['concepts/trend-context'],
      },
      loadedSkill: {
        skill: {
          name: 'price-action-research',
          content: 'skill-body',
        },
        references: [
          {
            name: 'concepts/trend-context',
            content: 'trend context',
            description: '趋势上下文概念',
          },
        ],
      },
    });
    const onSkillLoaded = jest.fn();

    const result = await service.streamMessage(
      {
        client_message_id: 'cmsg_skill_002',
        message: '请用 $price-action-research 分析这个反转',
        symbol: 'BTCUSDT',
      },
      {
        onSkillLoaded,
        onDone: jest.fn(),
      },
    );

    expect(onSkillLoaded).toHaveBeenCalledWith({
      skill_name: 'price-action-research',
      refs: ['concepts/trend-context'],
    });
    expect(result.md_skills_used).toEqual(['price-action-research']);
    expect(result.md_refs_loaded).toEqual(['concepts/trend-context']);
  });
});
