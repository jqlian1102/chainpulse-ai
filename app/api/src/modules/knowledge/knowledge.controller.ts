import { Controller, Get, Param, Query } from '@nestjs/common';

import { KnowledgeDetailDto } from './dto/knowledge-detail.dto';
import { KnowledgeListQueryDto } from './dto/knowledge-list-query.dto';
import { KnowledgeService } from './knowledge.service';

@Controller('knowledge')
export class KnowledgeController {
  constructor(private readonly knowledgeService: KnowledgeService) {}

  @Get()
  async list(@Query() query: KnowledgeListQueryDto): Promise<{
    list: KnowledgeDetailDto[];
    pagination: { page: number; page_size: number; total: number };
  }> {
    return this.knowledgeService.list(query);
  }

  @Get(':id')
  async getById(@Param('id') id: string): Promise<KnowledgeDetailDto> {
    return this.knowledgeService.getById(id);
  }
}
