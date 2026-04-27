import { Transform } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Max, Min } from 'class-validator';

export class CandleQueryDto {
  @IsString()
  symbol!: string;

  @IsString()
  @IsIn(['4h', '1h', '15m', '5m'])
  timeframe!: string;

  @IsOptional()
  @Transform(({ value }) => Number(value))
  @IsInt()
  @Min(1)
  @Max(500)
  limit?: number = 100;
}
