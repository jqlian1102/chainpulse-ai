import { ChatStreamService } from '../src/modules/chat/chat-stream.service';

describe('ChatStreamService', () => {
  it('writes session and done events to the response stream', async () => {
    const chunks: string[] = [];
    const response = {
      setHeader: jest.fn(),
      flushHeaders: jest.fn(),
      write: jest.fn((value: string) => {
        chunks.push(value);
      }),
      end: jest.fn(),
    };
    const chatService = {
      streamMessage: jest.fn(async (_payload, callbacks) => {
        callbacks.onSessionCreated?.({ session_id: 'sess_001' });
        callbacks.onDone?.({
          message_id: 'msg_001',
          tools_called: [],
          usage: { token_in: 1, token_out: 2 },
        });
      }),
    };
    const service = new ChatStreamService(chatService as never);

    await service.handle(response as never, {
      client_message_id: 'cmsg_001',
      message: 'BTC?',
    });

    expect(chunks.join('')).toContain('event: session_created');
    expect(chunks.join('')).toContain('event: done');
    expect(response.end).toHaveBeenCalled();
  });
});
