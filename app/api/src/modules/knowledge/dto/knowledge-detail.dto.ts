export interface KnowledgeDetailDto {
  id: string;
  knowledge_type: string;
  setup_type: string | null;
  market_condition: string | null;
  title: string;
  summary: string;
  success_pattern: string | null;
  failure_pattern: string | null;
  suggested_action: string | null;
  sample_size: number;
  win_rate: string | null;
  confidence_level: string | null;
  source_review_ids: string[];
  is_active: boolean;
  superseded_by: string | null;
  created_at: string;
  updated_at: string;
}
