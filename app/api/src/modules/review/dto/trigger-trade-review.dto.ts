import { IsString } from 'class-validator';

export class TriggerTradeReviewDto {
  @IsString()
  trade_uuid!: string;
}
