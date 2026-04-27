export interface ChatToolDefinition {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
}

export interface ChatToolResult {
  success: boolean;
  data?: unknown;
  error?: string;
  snapshot_time?: string | null;
}

export abstract class BaseChatTool {
  abstract readonly name: string;
  abstract readonly description: string;
  abstract readonly parameters: Record<string, unknown>;

  toDefinition(): ChatToolDefinition {
    return {
      name: this.name,
      description: this.description,
      parameters: this.parameters,
    };
  }

  abstract execute(args: Record<string, unknown>): Promise<ChatToolResult>;
}
