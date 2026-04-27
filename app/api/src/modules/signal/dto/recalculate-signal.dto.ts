import { IsString } from 'class-validator';

export class RecalculateSignalDto {
  @IsString()
  symbol!: string;
}
