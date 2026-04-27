'use client';

import { useEffect, useRef } from 'react';

import type { ChatMessageItem as ChatMessageItemType } from '@/lib/types';

import { ChatMessageItem } from './chat-message-item';

export function ChatMessageList({
  messages,
  onRetry,
}: {
  messages: ChatMessageItemType[];
  onRetry: (clientMessageId: string, content: string) => void;
}): React.JSX.Element {
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages]);

  return (
    <div className="flex h-full min-h-0 flex-col gap-3 overflow-y-auto px-1 py-1 pb-28 sm:px-2">
      {messages.map((message, index) => {
        const previousUserMessage = [...messages.slice(0, index)]
          .reverse()
          .find((item) => item.role === 'user' && item.client_message_id);

        return (
          <ChatMessageItem
            key={message.message_id}
            message={message}
            onRetry={
              message.status === 'error' && previousUserMessage?.client_message_id && previousUserMessage.content
                ? () =>
                    onRetry(
                      previousUserMessage.client_message_id as string,
                      previousUserMessage.content as string,
                    )
                : undefined
            }
          />
        );
      })}
      <div ref={bottomRef} />
    </div>
  );
}
