import { Injectable } from '@nestjs/common';

import { buildChatSystemPrompt } from './prompt/chat-system-prompt';
import { ChatToolDefinition } from './tools/base-chat-tool';

export interface ChatConversationMessage {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string | null;
  tool_calls?: Array<{
    id: string;
    function: { name: string; arguments: string };
  }>;
  tool_call_id?: string;
}

export interface ChatContextBuildInput {
  defaultSymbol: string;
  currentMessage: string;
  history: ChatConversationMessage[];
  tools: ChatToolDefinition[];
  skill:
    | {
        name: string;
        content: string;
      }
    | null;
  references: Array<{
    name: string;
    content: string;
  }>;
}

export interface ChatContextBuildResult {
  messages: ChatConversationMessage[];
  tools: ChatToolDefinition[];
}

@Injectable()
export class ChatContextBuilderService {
  private readonly maxHistoryItems = 12;

  async build(input: ChatContextBuildInput): Promise<ChatContextBuildResult> {
    const systemMessage: ChatConversationMessage = {
      role: 'system',
      content: buildChatSystemPrompt({
        defaultSymbol: input.defaultSymbol,
        skillContent: input.skill?.content ?? null,
        referenceContents: input.references.map((item) => item.content),
      }),
    };

    const trimmedHistory = input.history.slice(-this.maxHistoryItems);

    return {
      messages: [
        systemMessage,
        ...trimmedHistory,
        {
          role: 'user',
          content: input.currentMessage,
        },
      ],
      tools: input.tools,
    };
  }
}
