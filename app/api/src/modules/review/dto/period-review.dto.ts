export interface PeriodReviewSummary {
  overview: string;
  strongest_edge: string;
  weakest_edge: string;
}

export interface PeriodReviewDto {
  review_type: 'weekly' | 'monthly';
  period_start: string;
  period_end: string;
  total_trades: number;
  win_rate: string | null;
  avg_rr: string | null;
  best_setup_type: string | null;
  worst_setup_type: string | null;
  summary: PeriodReviewSummary;
  high_risk_patterns: string[];
  execution_biases: string[];
  review_status: string;
  created_at: string;
}
