export interface LlmRunListItemDto {
  run_uuid: string;
  task_type: string;
  related_entity_type: string | null;
  related_entity_id: string | null;
  model_name: string;
  prompt_version: string | null;
  status: string;
  token_in: number | null;
  token_out: number | null;
  latency_ms: number | null;
  error_message: string | null;
  created_at: Date;
}
