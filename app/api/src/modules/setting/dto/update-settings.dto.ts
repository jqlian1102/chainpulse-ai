import {
  ArrayNotEmpty,
  IsArray,
  IsBoolean,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  Min,
} from 'class-validator';

export class UpdateSettingsDto {
  @IsOptional()
  @IsArray()
  @ArrayNotEmpty()
  @IsString({ each: true })
  active_symbols?: string[];

  @IsOptional()
  @IsArray()
  @ArrayNotEmpty()
  @IsString({ each: true })
  active_timeframes?: string[];

  @IsOptional()
  @IsNumber()
  @Min(0.5)
  @Max(10)
  min_rr?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  score_threshold_push?: number;

  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(72)
  signal_expire_hours?: number;

  @IsOptional()
  @IsBoolean()
  telegram_enabled?: boolean;

  @IsOptional()
  @IsBoolean()
  llm_enabled?: boolean;

  @IsOptional()
  @IsString()
  llm_primary_model?: string;

  @IsOptional()
  @IsString()
  llm_backup_model?: string;
}
