import { ChatShell } from '@/components/chat/chat-shell';

export default function ChatPage(): React.JSX.Element {
  return (
    <div className="flex h-full min-h-0 flex-1 flex-col pb-2">
      <ChatShell />
    </div>
  );
}
