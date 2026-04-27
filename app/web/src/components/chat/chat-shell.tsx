'use client';

import { useEffect, useEffectEvent } from 'react';

import { useChatStore } from '@/stores/chat-store';

import { ChatEmptyState } from './chat-empty-state';
import { ChatInput } from './chat-input';
import { ChatMessageList } from './chat-message-list';
import { ChatSessionList } from './chat-session-list';

export function ChatShell(): React.JSX.Element {
  const {
    sessions,
    activeSessionId,
    messagesBySession,
    streaming,
    loadedSkills,
    defaultSymbol,
    error,
    loadSessions,
    loadMessages,
    selectSession,
    createDraftSession,
    sendStreamMessage,
    deleteSession,
    retryMessage,
    setDefaultSymbol,
  } = useChatStore();

  const activeMessages = activeSessionId ? messagesBySession[activeSessionId] ?? [] : [];
  const activeSession = sessions.find((item) => item.session_id === activeSessionId) ?? null;

  const loadInitial = useEffectEvent(async () => {
    await loadSessions();
  });

  useEffect(() => {
    void loadInitial();
  }, []);

  useEffect(() => {
    if (!activeSessionId || activeSessionId.startsWith('draft_')) {
      return;
    }
    if ((messagesBySession[activeSessionId] ?? []).length > 0) {
      return;
    }
    void loadMessages(activeSessionId);
  }, [activeSessionId, loadMessages, messagesBySession]);

  return (
    <section className="grid h-full min-h-0 flex-1 gap-4 lg:grid-cols-[236px_minmax(0,1fr)]">
      <ChatSessionList
        sessions={sessions}
        activeSessionId={activeSessionId}
        onSelect={(sessionId) => {
          selectSession(sessionId);
        }}
        onDelete={(sessionId) => {
          void deleteSession(sessionId);
        }}
      />

      <div className="relative flex h-full min-h-0 flex-col overflow-hidden rounded-[28px] border border-[var(--line)] bg-[linear-gradient(180deg,rgba(15,28,49,0.96),rgba(8,17,31,0.96))] shadow-[0_24px_72px_rgba(2,8,23,0.42)]">
        <div className="flex items-center justify-between gap-4 border-b border-[var(--line)]/70 px-5 py-4">
          <div className="min-w-0">
            <h2 className="mt-1 truncate text-2xl font-semibold tracking-tight">
              {activeSession?.title ?? '新建 AI 对话'}
            </h2>
            <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
              {loadedSkills.slice(0, 1).map((item) => (
                <span
                  key={item.skill_name}
                  className="rounded-full border border-[var(--bull)]/20 bg-[var(--bull)]/10 px-3 py-1 text-[var(--bull)]"
                >
                  {item.skill_name}
                </span>
              ))}
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <label className="text-[11px] uppercase tracking-[0.22em] text-[var(--muted)]">
              标的
            </label>
            <select
              value={defaultSymbol}
              onChange={(event) => setDefaultSymbol(event.target.value as 'BTCUSDT' | 'ETHUSDT')}
              className="rounded-full border border-[var(--line)]/80 bg-[rgba(8,17,31,0.82)] px-3 py-1.5 text-sm text-[var(--text)]"
            >
              <option value="BTCUSDT">BTCUSDT</option>
              <option value="ETHUSDT">ETHUSDT</option>
            </select>
            <button
              type="button"
              onClick={() => createDraftSession()}
              className="shrink-0 rounded-full border border-[var(--line)] bg-[var(--panel-strong)] px-3.5 py-1.5 text-sm text-[var(--muted)] transition hover:border-[var(--bull)] hover:text-[var(--text)]"
            >
              + 新建
            </button>
          </div>
        </div>

        {error ? (
          <div className="mx-4 mt-4 rounded-[18px] border border-[var(--bear)]/20 bg-[var(--bear)]/10 px-4 py-3 text-sm text-[var(--bear)]">
            {error}
          </div>
        ) : null}

        <div className="min-h-0 flex-1 px-3 py-3 pb-[210px]">
          {activeMessages.length === 0 ? (
            <ChatEmptyState
              onPick={(question) => {
                void sendStreamMessage(question);
              }}
            />
          ) : (
            <ChatMessageList
              messages={activeMessages}
              onRetry={(clientMessageId, content) => {
                void retryMessage(clientMessageId, content);
              }}
            />
          )}
        </div>

        <div className="absolute inset-x-0 bottom-0 z-10 border-t border-[var(--line)]/70 bg-[rgba(8,17,31,0.96)] px-4 py-3 backdrop-blur">
          <ChatInput
            disabled={streaming}
            onSubmit={async (message) => {
              await sendStreamMessage(message);
            }}
          />
        </div>
      </div>
    </section>
  );
}
