import { Injectable } from '@nestjs/common';

import { ChatToolRegistryService } from './chat-tool-registry.service';
import { ChatToolResult } from './tools/base-chat-tool';

@Injectable()
export class ChatToolExecutorService {
  private readonly timeoutMs = 3_000;

  constructor(private readonly registry: ChatToolRegistryService) {}

  async executeOne(name: string, args: Record<string, unknown>): Promise<ChatToolResult> {
    const tool = this.registry.get(name);

    if (!tool) {
      return {
        success: false,
        error: `unknown tool: ${name}`,
      };
    }

    return Promise.race([
      tool.execute(args),
      new Promise<ChatToolResult>((resolve) => {
        setTimeout(() => {
          resolve({
            success: false,
            error: `tool timeout: ${name}`,
          });
        }, this.timeoutMs);
      }),
    ]).catch((error: unknown) => ({
      success: false,
      error: error instanceof Error ? error.message : `tool failed: ${name}`,
    }));
  }

  async executeMany(
    items: Array<{ name: string; args: Record<string, unknown> }>,
  ): Promise<ChatToolResult[]> {
    return Promise.all(items.map((item) => this.executeOne(item.name, item.args)));
  }
}
