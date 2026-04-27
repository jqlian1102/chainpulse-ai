import { Transform } from 'class-transformer';
import { IsBoolean, IsDateString, IsIn, IsOptional, IsString } from 'class-validator';

function toStringValue(value: unknown): string | undefined {
  if (value === undefined || value === null || value === '') {
    return undefined;
  }

  return String(value);
}

export class CreateTradeDto {
  @IsString()
  signal_uuid!: string;

  @IsString()
  symbol!: string;

  @IsString()
  @IsIn(['long', 'short'])
  direction!: string;

  @IsDateString()
  entered_at!: string;

  @Transform(({ value }) => toStringValue(value))
  @IsString()
  entry_price!: string;

  @Transform(({ value }) => toStringValue(value))
  @IsString()
  stop_loss!: string;

  @Transform(({ value }) => toStringValue(value))
  @IsString()
  take_profit!: string;

  @IsBoolean()
  followed_plan!: boolean;

  @IsOptional()
  @IsString()
  execution_notes?: string;
}
