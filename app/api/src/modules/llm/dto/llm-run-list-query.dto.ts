import { IsOptional, IsString } from 'class-validator';

import { PaginationQueryDto } from '../../../common/dto/pagination-query.dto';

export class LlmRunListQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsString()
  task_type?: string;

  @IsOptional()
  @IsString()
  status?: string;
}
