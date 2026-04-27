export interface SystemSettingsDto {
  active_symbols: string[];
  active_timeframes: string[];
  min_rr: number;
  score_threshold_push: number;
  signal_expire_hours: number;
  telegram_enabled: boolean;
  llm_enabled: boolean;
  llm_primary_model: string;
  llm_backup_model: string;
}
