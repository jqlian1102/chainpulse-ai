'use client';

import { create } from 'zustand';

import {
  deleteChatSession,
  getChatCapabilities,
  listChatMessages,
  listChatSessions,
  streamChatMessage,
} from '@/lib/chat-api';
import type {
  ChatCapabilities,
  ChatMessageItem,
  ChatSessionItem,
  ChatSseEvent,
  ChatToolStatusItem,
} from '@/lib/types';

interface ChatStoreState {
  sessions: ChatSessionItem[];
  activeSessionId: string | null;
  messagesBySession: Record<string, ChatMessageItem[]>;
  nextCursorBySession: Record<string, string | null>;
  streaming: boolean;
  pendingToolCalls: ChatToolStatusItem[];
  loadedSkills: Array<{ skill_name: string; refs: string[] }>;
  defaultSymbol: 'BTCUSDT' | 'ETHUSDT';
  capabilities: ChatCapabilities | null;
  error: string | null;
  sendingMessageId: string | null;
  loadSessions: () => Promise<void>;
  loadMessages: (sessionId: string, options?: { append?: boolean }) => Promise<void>;
  selectSession: (sessionId: string | null) => void;
  ensureDraftSession: () => string;
  createDraftSession: () => void;
  sendStreamMessage: (
    message: string,
    options?: { clientMessageId?: string; appendUserMessage?: boolean },
  ) => Promise<void>;
  handleSseEvent: (event: ChatSseEvent, draftSessionId: string | null) => void;
  deleteSession: (sessionId: string) => Promise<void>;
  retryMessage: (clientMessageId: string, content: string) => Promise<void>;
  setDefaultSymbol: (symbol: 'BTCUSDT' | 'ETHUSDT') => void;
}

function createAssistantPlaceholder(clientMessageId: string): ChatMessageItem {
  return {
    message_id: `temp_assistant_${clientMessageId}`,
    client_message_id: null,
    role: 'assistant',
    content: '',
    tool_calls: null,
    tools_called: [],
    md_skills_used: [],
    md_refs_loaded: [],
    created_at: new Date().toISOString(),
    metadata: null,
    status: 'streaming',
    tool_statuses: [],
  };
}

export const useChatStore = create<ChatStoreState>((set, get) => ({
  sessions: [],
  activeSessionId: null,
  messagesBySession: {},
  nextCursorBySession: {},
  streaming: false,
  pendingToolCalls: [],
  loadedSkills: [],
  defaultSymbol: 'BTCUSDT',
  capabilities: null,
  error: null,
  sendingMessageId: null,
  loadSessions: async () => {
    const [sessions, capabilities] = await Promise.all([listChatSessions(), getChatCapabilities()]);
    set((state) => ({
      sessions: sessions.list,
      activeSessionId: state.activeSessionId ?? sessions.list[0]?.session_id ?? null,
      capabilities,
    }));
  },
  loadMessages: async (sessionId, options) => {
    const cursor = options?.append ? get().nextCursorBySession[sessionId] : null;
    const result = await listChatMessages(sessionId, cursor);
    set((state) => {
      const current = state.messagesBySession[sessionId] ?? [];
      return {
        messagesBySession: {
          ...state.messagesBySession,
          [sessionId]: options?.append ? [...result.list, ...current] : result.list,
        },
        nextCursorBySession: {
          ...state.nextCursorBySession,
          [sessionId]: result.next_cursor,
        },
      };
    });
  },
  selectSession: (sessionId) => {
    set({
      activeSessionId: sessionId,
      loadedSkills: [],
      pendingToolCalls: [],
      error: null,
    });
  },
  createDraftSession: () => {
    const sessionId = `draft_${crypto.randomUUID()}`;
    set((state) => ({
      activeSessionId: sessionId,
      loadedSkills: [],
      pendingToolCalls: [],
      error: null,
      sessions: [
        {
          session_id: sessionId,
          default_symbol: state.defaultSymbol,
          title: '新会话',
          message_count: 0,
          last_message_at: null,
          updated_at: new Date().toISOString(),
          is_draft: true,
        },
        ...state.sessions,
      ],
      messagesBySession: {
        ...state.messagesBySession,
        [sessionId]: [],
      },
    }));
  },
  ensureDraftSession: () => {
    const active = get().activeSessionId;
    if (active) {
      return active;
    }

    const sessionId = `draft_${crypto.randomUUID()}`;
    set((state) => ({
      activeSessionId: sessionId,
      sessions: [
        {
          session_id: sessionId,
          default_symbol: state.defaultSymbol,
          title: '新会话',
          message_count: 0,
          last_message_at: null,
          updated_at: new Date().toISOString(),
          is_draft: true,
        },
        ...state.sessions,
      ],
      messagesBySession: {
        ...state.messagesBySession,
        [sessionId]: [],
      },
    }));

    return sessionId;
  },
  sendStreamMessage: async (message, options) => {
    const draftSessionId = get().ensureDraftSession();
    const sessionId = get().activeSessionId ?? draftSessionId;
    const currentMessages = get().messagesBySession[sessionId] ?? [];
    const clientMessageId = options?.clientMessageId ?? crypto.randomUUID();
    const userMessage: ChatMessageItem = {
      message_id: `temp_user_${clientMessageId}`,
      client_message_id: clientMessageId,
      role: 'user',
      content: message,
      tool_calls: null,
      tools_called: [],
      md_skills_used: [],
      md_refs_loaded: [],
      created_at: new Date().toISOString(),
      metadata: null,
      status: 'done',
    };
    const assistantPlaceholder = createAssistantPlaceholder(clientMessageId);
    const appendUserMessage = options?.appendUserMessage ?? true;

    set((state) => ({
      streaming: true,
      error: null,
      sendingMessageId: clientMessageId,
      loadedSkills: [],
      pendingToolCalls: [],
      messagesBySession: {
        ...state.messagesBySession,
        [sessionId]: appendUserMessage
          ? [...currentMessages, userMessage, assistantPlaceholder]
          : [
              ...currentMessages.filter(
                (item) =>
                  !(
                    item.role === 'assistant' &&
                    item.status === 'error' &&
                    item.message_id.startsWith('temp_assistant_')
                  ),
              ),
              assistantPlaceholder,
            ],
      },
    }));

    try {
      for await (const event of streamChatMessage({
        session_id: sessionId.startsWith('draft_') ? undefined : sessionId,
        client_message_id: clientMessageId,
        message,
        symbol: get().defaultSymbol,
      })) {
        get().handleSseEvent(event, sessionId.startsWith('draft_') ? sessionId : null);
      }

      const finalSessionId = get().activeSessionId ?? sessionId;
      if (finalSessionId && !finalSessionId.startsWith('draft_')) {
        await Promise.all([get().loadSessions(), get().loadMessages(finalSessionId)]);
      }
    } catch (error) {
      set((state) => ({
        streaming: false,
        sendingMessageId: null,
        error: error instanceof Error ? error.message : '流式发送失败',
        messagesBySession: {
          ...state.messagesBySession,
          [sessionId]: (state.messagesBySession[sessionId] ?? []).map((item) =>
            item.message_id === assistantPlaceholder.message_id
              ? {
                  ...item,
                  status: 'error',
                }
              : item,
          ),
        },
      }));
    }
  },
  handleSseEvent: (event, draftSessionId) => {
    const activeSessionId = get().activeSessionId;
    const sessionId = event.type === 'session_created' ? draftSessionId ?? activeSessionId : activeSessionId;

    if (!sessionId) {
      return;
    }

    if (event.type === 'heartbeat') {
      return;
    }

    if (event.type === 'session_created' && draftSessionId) {
      const realSessionId = event.data.session_id;
      const draftMessages = get().messagesBySession[draftSessionId] ?? [];
      set((state) => {
        const nextMessages = { ...state.messagesBySession };
        delete nextMessages[draftSessionId];
        nextMessages[realSessionId] = draftMessages;

        return {
          activeSessionId: realSessionId,
          sessions: state.sessions.map((item) =>
            item.session_id === draftSessionId
              ? {
                  ...item,
                  session_id: realSessionId,
                  is_draft: false,
                }
              : item,
          ),
          messagesBySession: nextMessages,
        };
      });
      return;
    }

    const effectiveSessionId = get().activeSessionId ?? sessionId;
    const messages = get().messagesBySession[effectiveSessionId] ?? [];
    const assistantIndex = [...messages]
      .reverse()
      .findIndex((item) => item.role === 'assistant' && item.status !== 'done');
    const actualAssistantIndex =
      assistantIndex === -1 ? -1 : messages.length - assistantIndex - 1;

    if (event.type === 'session_updated') {
      set((state) => ({
        sessions: state.sessions.map((item) =>
          item.session_id === event.data.session_id
            ? {
                ...item,
                title: event.data.title,
              }
            : item,
        ),
      }));
      return;
    }

    if (event.type === 'md_skill_loaded') {
      set((state) => ({
        loadedSkills: [...state.loadedSkills, event.data],
      }));
      if (actualAssistantIndex >= 0) {
        const nextMessages = [...messages];
        nextMessages[actualAssistantIndex] = {
          ...nextMessages[actualAssistantIndex],
          md_skills_used: [event.data.skill_name],
          md_refs_loaded: event.data.refs,
        };
        set((state) => ({
          messagesBySession: {
            ...state.messagesBySession,
            [effectiveSessionId]: nextMessages,
          },
        }));
      }
      return;
    }

    if (event.type === 'tool_call') {
      const toolStatus: ChatToolStatusItem = {
        tool_name: event.data.tool_name,
        status: 'running',
        arguments: event.data.arguments,
      };
      const nextMessages = [...messages];
      if (actualAssistantIndex >= 0) {
        const currentToolStatuses = nextMessages[actualAssistantIndex].tool_statuses ?? [];
        nextMessages[actualAssistantIndex] = {
          ...nextMessages[actualAssistantIndex],
          tool_statuses: [...currentToolStatuses, toolStatus],
        };
      }
      set((state) => ({
        pendingToolCalls: [...state.pendingToolCalls, toolStatus],
        messagesBySession: {
          ...state.messagesBySession,
          [effectiveSessionId]: nextMessages,
        },
      }));
      return;
    }

    if (event.type === 'tool_result') {
      const nextMessages = [...messages];
      if (actualAssistantIndex >= 0) {
        nextMessages[actualAssistantIndex] = {
          ...nextMessages[actualAssistantIndex],
          tool_statuses: (nextMessages[actualAssistantIndex].tool_statuses ?? []).map((item) =>
            item.tool_name === event.data.tool_name && item.status === 'running'
              ? {
                  ...item,
                  status: event.data.status,
                  latency_ms: event.data.latency_ms,
                  summary: event.data.summary,
                }
              : item,
          ),
        };
      }
      set((state) => ({
        pendingToolCalls: state.pendingToolCalls.map((item) =>
          item.tool_name === event.data.tool_name && item.status === 'running'
            ? {
                ...item,
                status: event.data.status,
                latency_ms: event.data.latency_ms,
                summary: event.data.summary,
              }
            : item,
        ),
        messagesBySession: {
          ...state.messagesBySession,
          [effectiveSessionId]: nextMessages,
        },
      }));
      return;
    }

    if (event.type === 'token') {
      if (actualAssistantIndex < 0) {
        return;
      }
      const nextMessages = [...messages];
      nextMessages[actualAssistantIndex] = {
        ...nextMessages[actualAssistantIndex],
        status: 'streaming',
        content: `${nextMessages[actualAssistantIndex].content ?? ''}${event.data.content}`,
      };
      set((state) => ({
        messagesBySession: {
          ...state.messagesBySession,
          [effectiveSessionId]: nextMessages,
        },
      }));
      return;
    }

    if (event.type === 'replayed_message') {
      if (actualAssistantIndex < 0) {
        return;
      }
      const nextMessages = [...messages];
      nextMessages[actualAssistantIndex] = {
        ...nextMessages[actualAssistantIndex],
        message_id: event.data.message_id,
        content: event.data.reply,
        tools_called: event.data.tools_called,
        status: 'done',
      };
      set((state) => ({
        streaming: false,
        sendingMessageId: null,
        messagesBySession: {
          ...state.messagesBySession,
          [effectiveSessionId]: nextMessages,
        },
      }));
      return;
    }

    if (event.type === 'done') {
      if (actualAssistantIndex >= 0) {
        const nextMessages = [...messages];
        nextMessages[actualAssistantIndex] = {
          ...nextMessages[actualAssistantIndex],
          message_id: event.data.message_id,
          tools_called: event.data.tools_called,
          status: 'done',
        };
        set((state) => ({
          streaming: false,
          sendingMessageId: null,
          messagesBySession: {
            ...state.messagesBySession,
            [effectiveSessionId]: nextMessages,
          },
        }));
      }
      return;
    }

    if (event.type === 'error') {
      if (actualAssistantIndex < 0) {
        return;
      }
      const nextMessages = [...messages];
      nextMessages[actualAssistantIndex] = {
        ...nextMessages[actualAssistantIndex],
        content: event.data.partial_content ?? nextMessages[actualAssistantIndex].content,
        status: 'error',
      };
      set((state) => ({
        streaming: false,
        sendingMessageId: null,
        error: event.data.message,
        messagesBySession: {
          ...state.messagesBySession,
          [effectiveSessionId]: nextMessages,
        },
      }));
    }
  },
  deleteSession: async (sessionId) => {
    await deleteChatSession(sessionId);
    set((state) => {
      const nextMessages = { ...state.messagesBySession };
      delete nextMessages[sessionId];
      const nextSessions = state.sessions.filter((item) => item.session_id !== sessionId);

      return {
        sessions: nextSessions,
        activeSessionId:
          state.activeSessionId === sessionId ? nextSessions[0]?.session_id ?? null : state.activeSessionId,
        messagesBySession: nextMessages,
      };
    });
  },
  retryMessage: async (clientMessageId, content) => {
    await get().sendStreamMessage(content, {
      clientMessageId,
      appendUserMessage: false,
    });
  },
  setDefaultSymbol: (symbol) => set({ defaultSymbol: symbol }),
}));
