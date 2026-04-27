import { Test } from '@nestjs/testing';
import { lastValueFrom, of } from 'rxjs';

import { ResponseTransformInterceptor } from '../src/common/interceptors/response-transform.interceptor';
import { ChatController } from '../src/modules/chat/chat.controller';
import { ChatService } from '../src/modules/chat/chat.service';
import { ChatStreamService } from '../src/modules/chat/chat-stream.service';

describe('Chat API contracts', () => {
  let controller: ChatController;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [ChatController],
      providers: [
        {
          provide: ChatService,
          useValue: {
            sendMessage: async () => ({
              session_id: 'sess_001',
              message_id: 'msg_001',
              reply: '当前 BTC 偏多。',
              tools_called: ['get_market_overview'],
              md_skills_used: [],
              md_refs_loaded: [],
              data_timestamp: '2026-04-12T12:00:00.000Z',
            }),
            listSessions: async () => ({
              list: [],
              pagination: { page: 1, page_size: 20, total: 0 },
            }),
            listMessages: async () => ({
              list: [],
              next_cursor: null,
            }),
            deleteSession: async () => ({
              session_id: 'sess_001',
              deleted: true,
            }),
            getCapabilities: async () => ({
              tools: [],
              skills: [],
            }),
          },
        },
        {
          provide: ChatStreamService,
          useValue: {
            handle: jest.fn(),
          },
        },
      ],
    }).compile();

    controller = moduleRef.get(ChatController);
  });

  it('wraps sendMessage in the standard response envelope', async () => {
    const interceptor = new ResponseTransformInterceptor();
    const payload = await controller.sendMessage({
      client_message_id: 'cmsg_001',
      message: 'BTC 现在什么情况？',
    });
    const response = await lastValueFrom(
      interceptor.intercept({} as never, {
        handle: () => of(payload),
      }),
    );

    expect(response).toEqual({
      code: 0,
      message: 'ok',
      data: expect.objectContaining({
        session_id: 'sess_001',
        message_id: 'msg_001',
      }),
    });
  });
});
