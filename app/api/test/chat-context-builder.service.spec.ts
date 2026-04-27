import { ChatContextBuilderService } from '../src/modules/chat/chat-context-builder.service';

describe('ChatContextBuilderService', () => {
  it('places system prompt first and current user message last', async () => {
    const service = new ChatContextBuilderService();

    const result = await service.build({
      defaultSymbol: 'BTCUSDT',
      currentMessage: 'BTC 现在什么情况？',
      history: [
        {
          role: 'user',
          content: '之前的问题',
        },
      ],
      tools: [],
      skill: {
        name: 'wyckoff-trading',
        content: '威科夫技能内容',
      },
      references: [],
    });

    expect(result.messages[0]).toEqual(
      expect.objectContaining({
        role: 'system',
      }),
    );
    expect(result.messages.at(-1)).toEqual({
      role: 'user',
      content: 'BTC 现在什么情况？',
    });
    expect(result.messages[0]?.content).toContain('BTCUSDT');
    expect(result.messages[0]?.content).toContain('威科夫技能内容');
  });
});
