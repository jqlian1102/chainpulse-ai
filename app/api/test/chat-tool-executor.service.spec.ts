import { ChatToolExecutorService } from '../src/modules/chat/chat-tool-executor.service';
import { ChatToolRegistryService } from '../src/modules/chat/chat-tool-registry.service';
import { BaseChatTool } from '../src/modules/chat/tools/base-chat-tool';

class DummyTool extends BaseChatTool {
  readonly name = 'dummy_tool';
  readonly description = 'dummy';
  readonly parameters = { type: 'object', properties: {} };

  async execute(): Promise<{ success: boolean; data: { ok: boolean } }> {
    return {
      success: true,
      data: { ok: true },
    };
  }
}

describe('ChatToolExecutorService', () => {
  it('executes a known tool', async () => {
    const registry = new ChatToolRegistryService([new DummyTool()]);
    const service = new ChatToolExecutorService(registry);

    await expect(service.executeOne('dummy_tool', {})).resolves.toEqual({
      success: true,
      data: { ok: true },
    });
  });

  it('wraps unknown tools as structured errors', async () => {
    const registry = new ChatToolRegistryService([]);
    const service = new ChatToolExecutorService(registry);

    await expect(service.executeOne('missing_tool', {})).resolves.toEqual({
      success: false,
      error: 'unknown tool: missing_tool',
    });
  });
});
