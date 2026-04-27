import { Transform } from 'class-transformer';
import { IsDateString, IsIn, IsOptional, IsString } from 'class-validator';

function toStringValue(value: unknown): string | undefined {
  if (value === undefined || value === null || value === '') {
    return undefined;
  }

  return String(value);
}

export class UpdateTradeDto {
  @IsOptional()
  @IsDateString()
  exited_at?: string;

  @IsOptional()
  @Transform(({ value }) => toStringValue(value))
  @IsString()
  exit_price?: string;

  @IsOptional()
  @IsString()
  @IsIn(['tp_hit', 'sl_hit', 'manual_exit', 'breakeven'])
  result_label?: string;

  @IsOptional()
  @Transform(({ value }) => toStringValue(value))
  @IsString()
  pnl_amount?: string;

  @IsOptional()
  @Transform(({ value }) => toStringValue(value))
  @IsString()
  pnl_percent?: string;

  @IsOptional()
  @Transform(({ value }) => toStringValue(value))
  @IsString()
  rr_realized?: string;
}
