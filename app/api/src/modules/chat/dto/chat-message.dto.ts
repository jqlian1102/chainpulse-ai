export interface ChatMessageDto {
  message_id: string;
  client_message_id: string | null;
  role: 'user' | 'assistant';
  content: string | null;
  tool_calls: Array<{
    id: string;
    name: string;
    arguments: Record<string, unknown>;
    success?: boolean;
    error?: string | null;
    snapshot_time?: string | null;
  }> | null;
  tools_called: string[];
  md_skills_used: string[];
  md_refs_loaded: string[];
  created_at: string;
  metadata: Record<string, unknown> | null;
}
