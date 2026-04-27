'use client';

import { formatChatContentTimestamps, formatLocalDateTimeLabel } from '@/lib/labels';
import type { ChatMessageItem as ChatMessageItemType } from '@/lib/types';

import { ChatSkillBadge } from './chat-skill-badge';
import { ChatToolStatus } from './chat-tool-status';

export function ChatMessageItem({
  message,
  onRetry,
}: {
  message: ChatMessageItemType;
  onRetry?: () => void;
}): React.JSX.Element {
  const isUser = message.role === 'user';
  const displayContent = message.content?.trim()
    ? formatChatContentTimestamps(message.content)
    : isUser
      ? null
      : '...';

  return (
    <article className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}>
      <div
        className={`rounded-[24px] border px-4 py-3 shadow-[0_16px_40px_rgba(2,8,23,0.16)] ${
          isUser
            ? 'max-w-[68%] border-[var(--bull)]/20 bg-[var(--bull)]/12'
            : 'max-w-[min(94%,62rem)] border-[var(--line)]/75 bg-[rgba(15,28,49,0.92)]'
        }`}
      >
        <div className="text-xs uppercase tracking-[0.2em] text-[var(--muted)]">
          {isUser ? 'User' : 'Assistant'}
        </div>
        <div className="mt-2 whitespace-pre-wrap text-sm leading-7 text-[var(--text)]">
          {displayContent}
        </div>
        <div className="mt-3 text-xs text-[var(--muted)]/80">
          {formatLocalDateTimeLabel(message.created_at)}
        </div>
        {message.md_skills_used.length > 0 ? (
          <ChatSkillBadge
            skillName={message.md_skills_used[0]}
            refs={message.md_refs_loaded}
          />
        ) : null}
        <ChatToolStatus items={message.tool_statuses ?? []} />
        {message.status === 'error' ? (
          <div className="mt-3 flex items-center justify-between gap-3 text-xs text-[var(--bear)]">
            <span>本次回复失败，可重新发送问题重试。</span>
            {onRetry ? (
              <button
                type="button"
                onClick={onRetry}
                className="rounded-full border border-[var(--bear)]/30 px-3 py-1 text-[var(--bear)] transition hover:bg-[var(--bear)]/10"
              >
                重试
              </button>
            ) : null}
          </div>
        ) : null}
      </div>
    </article>
  );
}
