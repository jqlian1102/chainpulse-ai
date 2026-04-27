export interface TradeReviewDto {
  trade_uuid: string;
  review_time: string;
  execution_quality: string | null;
  outcome_quality: string | null;
  model_effectiveness: string | null;
  review_summary: string | null;
  key_lesson: string | null;
  next_time_suggestion: string | null;
  tags: string[];
  review_status: string;
  created_at: string;
}
