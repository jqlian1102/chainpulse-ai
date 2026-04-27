import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Queue } from 'bullmq';
import { Repository } from 'typeorm';

import { LlmService } from '../llm/llm.service';
import {
  KNOWLEDGE_DISTILL_QUEUE,
  KnowledgeDistillJobPayload,
} from '../queue/queue.constants';
import { PeriodReviewEntity } from '../review/period-review.entity';
import { KnowledgeDetailDto } from './dto/knowledge-detail.dto';
import { KnowledgeListQueryDto } from './dto/knowledge-list-query.dto';
import { StrategyKnowledgeEntity } from './strategy-knowledge.entity';

@Injectable()
export class KnowledgeService {
  constructor(
    @InjectRepository(StrategyKnowledgeEntity)
    private readonly knowledgeRepository: Repository<StrategyKnowledgeEntity>,
    @InjectRepository(PeriodReviewEntity)
    private readonly periodReviewRepository: Repository<PeriodReviewEntity>,
    @Inject(KNOWLEDGE_DISTILL_QUEUE)
    private readonly knowledgeQueue: Queue<KnowledgeDistillJobPayload>,
    private readonly llmService: LlmService,
  ) {}

  async enqueuePeriodKnowledgeDistill(periodReviewId: string): Promise<void> {
    const review = await this.periodReviewRepository.findOne({
      where: { id: periodReviewId },
    });

    if (!review) {
      return;
    }

    await this.knowledgeQueue.add('knowledge.distill', {
      periodReviewId,
    });
  }

  async processKnowledgeDistillJob(periodReviewId: string): Promise<KnowledgeDetailDto[]> {
    const review = await this.periodReviewRepository.findOne({
      where: { id: periodReviewId },
    });

    if (!review) {
      throw new NotFoundException('period review not found');
    }

    const result = await this.llmService.generateKnowledgeDistill({
      period_review_id: String(review.id),
      period: review.review_type,
      sample_size: review.total_trades ?? 0,
      win_rate: review.win_rate ? Number(review.win_rate) : 0,
      avg_rr: review.avg_rr ? Number(review.avg_rr) : 0,
      best_setup_type: review.best_setup_type,
      worst_setup_type: review.worst_setup_type,
      summary: this.readSummary(review.summary),
      high_risk_patterns: this.toStringArray(review.high_risk_patterns),
      execution_biases: this.toStringArray(review.execution_biases),
    });

    const created = await this.knowledgeRepository.save(
      result.knowledge_entries.map((item) =>
        this.knowledgeRepository.create({
          knowledge_type: item.knowledge_type,
          setup_type: item.setup_type,
          market_condition: item.market_condition,
          title: item.title,
          summary: item.description,
          success_pattern: item.success_pattern,
          failure_pattern: item.failure_pattern,
          suggested_action: item.suggested_action,
          sample_size: review.total_trades ?? 0,
          win_rate: review.win_rate,
          confidence_level: item.confidence,
          source_review_ids: [String(review.id)],
          is_active: true,
          superseded_by: null,
        }),
      ),
    );

    return created.map((item) => this.toDetailDto(item));
  }

  async list(
    query: KnowledgeListQueryDto,
  ): Promise<{
    list: KnowledgeDetailDto[];
    pagination: { page: number; page_size: number; total: number };
  }> {
    const page = query.page ?? 1;
    const pageSize = query.page_size ?? 20;
    const qb = this.knowledgeRepository.createQueryBuilder('knowledge');

    qb.where('knowledge.is_active = :isActive', {
      isActive: true,
    });

    if (query.knowledge_type) {
      qb.andWhere('knowledge.knowledge_type = :knowledgeType', {
        knowledgeType: query.knowledge_type,
      });
    }

    if (query.setup_type) {
      qb.andWhere('knowledge.setup_type = :setupType', {
        setupType: query.setup_type,
      });
    }

    qb.orderBy('knowledge.created_at', 'DESC');

    const list = await qb.getMany();
    const dedupedList = this.deduplicateKnowledgeEntries(list);
    const total = dedupedList.length;
    const pagedList = dedupedList.slice((page - 1) * pageSize, page * pageSize);

    return {
      list: pagedList.map((item) => this.toDetailDto(item)),
      pagination: {
        page,
        page_size: pageSize,
        total,
      },
    };
  }

  async getById(id: string): Promise<KnowledgeDetailDto> {
    const entity = await this.knowledgeRepository.findOne({
      where: { id },
    });

    if (!entity) {
      throw new NotFoundException('knowledge not found');
    }

    return this.toDetailDto(entity);
  }

  private toDetailDto(entity: StrategyKnowledgeEntity): KnowledgeDetailDto {
    return {
      id: entity.id,
      knowledge_type: entity.knowledge_type,
      setup_type: entity.setup_type,
      market_condition: entity.market_condition,
      title: entity.title,
      summary: entity.summary,
      success_pattern: entity.success_pattern,
      failure_pattern: entity.failure_pattern,
      suggested_action: entity.suggested_action,
      sample_size: entity.sample_size,
      win_rate: entity.win_rate,
      confidence_level: entity.confidence_level,
      source_review_ids: this.toStringArray(entity.source_review_ids),
      is_active: entity.is_active,
      superseded_by: entity.superseded_by,
      created_at: entity.created_at.toISOString(),
      updated_at: entity.updated_at.toISOString(),
    };
  }

  private toStringArray(input: unknown): string[] {
    return Array.isArray(input)
      ? input.filter((item): item is string => typeof item === 'string')
      : [];
  }

  private readSummary(input: unknown): {
    overview: string;
    strongest_edge: string;
    weakest_edge: string;
  } {
    const summary =
      typeof input === 'object' && input !== null ? (input as Record<string, unknown>) : {};

    return {
      overview: typeof summary.overview === 'string' ? summary.overview : '',
      strongest_edge:
        typeof summary.strongest_edge === 'string' ? summary.strongest_edge : '',
      weakest_edge: typeof summary.weakest_edge === 'string' ? summary.weakest_edge : '',
    };
  }

  private deduplicateKnowledgeEntries(
    entries: StrategyKnowledgeEntity[],
  ): StrategyKnowledgeEntity[] {
    const seen = new Map<string, StrategyKnowledgeEntity>();

    for (const entry of entries) {
      const fingerprint = [
        entry.knowledge_type,
        entry.setup_type ?? '',
        entry.market_condition ?? '',
        entry.title.trim(),
        entry.summary.trim(),
      ].join('::');
      const existing = seen.get(fingerprint);

      if (!existing) {
        seen.set(fingerprint, entry);
        continue;
      }

      existing.source_review_ids = [
        ...new Set([...this.toStringArray(existing.source_review_ids), ...this.toStringArray(entry.source_review_ids)]),
      ];
      existing.sample_size = Math.max(existing.sample_size ?? 0, entry.sample_size ?? 0);

      if (entry.updated_at.getTime() > existing.updated_at.getTime()) {
        seen.set(fingerprint, {
          ...entry,
          source_review_ids: existing.source_review_ids,
          sample_size: existing.sample_size,
        });
      }
    }

    return [...seen.values()];
  }
}
