'use client';

import type { ChatToolStatusItem } from '@/lib/types';

export function ChatToolStatus({
  items,
}: {
  items: ChatToolStatusItem[];
}): React.JSX.Element | null {
  if (items.length === 0) {
    return null;
  }

  return (
    <div className="mt-3 flex flex-wrap gap-2">
      {items.map((item, index) => (
        <span
          key={`${item.tool_name}-${index}`}
          className={`rounded-full border px-3 py-1 text-xs ${
            item.status === 'running'
              ? 'border-[var(--accent)]/30 bg-[var(--accent)]/10 text-[var(--accent)]'
              : item.status === 'success'
                ? 'border-[var(--bull)]/30 bg-[var(--bull)]/10 text-[var(--bull)]'
                : 'border-[var(--bear)]/30 bg-[var(--bear)]/10 text-[var(--bear)]'
          }`}
        >
          {item.tool_name}
          {item.status === 'running' ? ' 处理中' : null}
          {item.latency_ms ? ` ${item.latency_ms}ms` : null}
        </span>
      ))}
    </div>
  );
}
