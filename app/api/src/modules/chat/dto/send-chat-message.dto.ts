import { IsIn, IsOptional, IsString, Length, Matches } from 'class-validator';

export class SendChatMessageDto {
  @IsOptional()
  @IsString()
  @Length(1, 64)
  @Matches(/^[A-Za-z0-9_]+$/)
  session_id?: string;

  @IsString()
  @Length(1, 64)
  client_message_id!: string;

  @IsString()
  @Length(1, 2000)
  message!: string;

  @IsOptional()
  @IsIn(['BTCUSDT', 'ETHUSDT'])
  symbol?: 'BTCUSDT' | 'ETHUSDT';
}
