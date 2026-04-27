import { Injectable } from '@nestjs/common';

import { BaseChatTool, ChatToolDefinition } from './tools/base-chat-tool';

@Injectable()
export class ChatToolRegistryService {
  constructor(private readonly tools: BaseChatTool[]) {}

  list(): BaseChatTool[] {
    return this.tools;
  }

  definitions(): ChatToolDefinition[] {
    return this.tools.map((tool) => tool.toDefinition());
  }

  get(name: string): BaseChatTool | null {
    return this.tools.find((tool) => tool.name === name) ?? null;
  }
}
