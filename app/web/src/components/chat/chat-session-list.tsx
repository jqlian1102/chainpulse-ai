'use client';

import { formatLocalDateTimeLabel } from '@/lib/labels';

import type { ChatSessionItem } from '@/lib/types';

export function ChatSessionList({
  sessions,
  activeSessionId,
  onSelect,
  onDelete,
}: {
  sessions: ChatSessionItem[];
  activeSessionId: string | null;
  onSelect: (sessionId: string) => void;
  onDelete: (sessionId: string) => void;
}): React.JSX.Element {
  return (
    <aside className="flex h-full min-h-0 flex-col rounded-[24px] border border-[var(--line)]/60 bg-[rgba(9,17,30,0.56)] p-3.5">
      <div className="mb-3">
        <h2 className="mt-1 text-base font-semibold">会话列表</h2>
      </div>
      <div className="flex flex-1 flex-col gap-2 overflow-y-auto pr-1">
        {sessions.map((session) => {
          const active = activeSessionId === session.session_id;
          return (
            <button
              key={session.session_id}
              type="button"
              onClick={() => onSelect(session.session_id)}
              className={`rounded-[20px] border px-3.5 py-3 text-left transition ${
                active
                  ? 'border-[var(--bull)]/35 bg-[var(--bull)]/12 shadow-[0_12px_32px_rgba(20,184,166,0.12)]'
                  : 'border-[var(--line)]/70 bg-[rgba(10,20,36,0.72)] hover:border-[var(--bull)]/20'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-[var(--text)]">
                    {session.title ?? '未命名会话'}
                  </p>
                  <p className="mt-1 text-xs text-[var(--muted)]">
                    {session.default_symbol} · {session.message_count} 条消息
                  </p>
                  {session.last_message_at ? (
                    <p className="mt-1 text-xs text-[var(--muted)]/80">
                      {formatLocalDateTimeLabel(session.last_message_at)}
                    </p>
                  ) : null}
                </div>
                {!session.is_draft ? (
                  <span
                    role="button"
                    tabIndex={0}
                    onClick={(event) => {
                      event.stopPropagation();
                      onDelete(session.session_id);
                    }}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault();
                        event.stopPropagation();
                        onDelete(session.session_id);
                      }
                    }}
                    className="text-xs text-[var(--muted)] hover:text-[var(--bear)]"
                  >
                    删除
                  </span>
                ) : null}
              </div>
            </button>
          );
        })}
      </div>
    </aside>
  );
}
