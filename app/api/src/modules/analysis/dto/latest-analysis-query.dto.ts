import { IsIn, IsOptional, IsString } from 'class-validator';

export class LatestAnalysisQueryDto {
  @IsString()
  symbol!: string;

  @IsOptional()
  @IsString()
  @IsIn(['4h', '1h', '15m', '5m'])
  timeframe?: string;
}
