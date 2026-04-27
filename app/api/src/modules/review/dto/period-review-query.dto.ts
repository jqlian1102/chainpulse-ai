import { IsDateString, IsIn, IsString } from 'class-validator';

export class PeriodReviewQueryDto {
  @IsString()
  @IsIn(['weekly', 'monthly'])
  type!: 'weekly' | 'monthly';

  @IsDateString()
  start!: string;

  @IsDateString()
  end!: string;
}
