import { LlmRunListItemDto } from './llm-run-list-item.dto';

export interface LlmRunDetailDto extends LlmRunListItemDto {
  input_payload: Record<string, unknown> | null;
  output_payload: Record<string, unknown> | null;
}
