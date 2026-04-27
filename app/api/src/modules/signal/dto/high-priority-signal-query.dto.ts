import { IsOptional, IsString } from 'class-validator';

export class HighPrioritySignalQueryDto {
  @IsOptional()
  @IsString()
  symbol?: string;
}
