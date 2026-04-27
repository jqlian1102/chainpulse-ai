import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { FindOptionsWhere, Repository } from 'typeorm';

import { LlmRunDetailDto } from './dto/llm-run-detail.dto';
import { LlmRunListItemDto } from './dto/llm-run-list-item.dto';
import { LlmRunListQueryDto } from './dto/llm-run-list-query.dto';
import { LlmRunEntity } from './llm-run.entity';

@Injectable()
export class LlmAuditService {
  constructor(
    @InjectRepository(LlmRunEntity)
    private readonly llmRunRepository: Repository<LlmRunEntity>,
  ) {}

  async list(
    query: LlmRunListQueryDto,
  ): Promise<{
    list: LlmRunListItemDto[];
    pagination: { page: number; page_size: number; total: number };
  }> {
    const page = query.page ?? 1;
    const pageSize = query.page_size ?? 20;
    const where: FindOptionsWhere<LlmRunEntity> = {};

    if (query.task_type) {
      where.task_type = query.task_type;
    }

    if (query.status) {
      where.status = query.status;
    }

    const [rows, total] = await this.llmRunRepository.findAndCount({
      where,
      order: {
        created_at: 'DESC',
      },
      skip: (page - 1) * pageSize,
      take: pageSize,
    });

    return {
      list: rows.map((row) => this.toListItem(row)),
      pagination: {
        page,
        page_size: pageSize,
        total,
      },
    };
  }

  async getByRunUuid(runUuid: string): Promise<LlmRunDetailDto> {
    const row = await this.llmRunRepository.findOne({
      where: {
        run_uuid: runUuid,
      },
    });

    if (!row) {
      throw new NotFoundException('llm run not found');
    }

    return {
      ...this.toListItem(row),
      input_payload: row.input_payload,
      output_payload: row.output_payload,
    };
  }

  private toListItem(row: LlmRunEntity): LlmRunListItemDto {
    return {
      run_uuid: row.run_uuid,
      task_type: row.task_type,
      related_entity_type: row.related_entity_type,
      related_entity_id: row.related_entity_id,
      model_name: row.model_name,
      prompt_version: row.prompt_version,
      status: row.status,
      token_in: row.token_in,
      token_out: row.token_out,
      latency_ms: row.latency_ms,
      error_message: row.error_message,
      created_at: row.created_at,
    };
  }
}
