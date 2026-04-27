import { Controller, Get, Param, Query } from '@nestjs/common';

import { LlmRunDetailDto } from './dto/llm-run-detail.dto';
import { LlmRunListItemDto } from './dto/llm-run-list-item.dto';
import { LlmRunListQueryDto } from './dto/llm-run-list-query.dto';
import { LlmAuditService } from './llm-audit.service';

@Controller('llm')
export class LlmController {
  constructor(private readonly llmAuditService: LlmAuditService) {}

  @Get('runs')
  async list(
    @Query() query: LlmRunListQueryDto,
  ): Promise<{
    list: LlmRunListItemDto[];
    pagination: { page: number; page_size: number; total: number };
  }> {
    return this.llmAuditService.list(query);
  }

  @Get('runs/:run_uuid')
  async getByRunUuid(@Param('run_uuid') runUuid: string): Promise<LlmRunDetailDto> {
    return this.llmAuditService.getByRunUuid(runUuid);
  }
}
