import { IsString } from 'class-validator';

export class PreviewTradeExecutionDto {
  @IsString()
  signal_uuid!: string;
}
