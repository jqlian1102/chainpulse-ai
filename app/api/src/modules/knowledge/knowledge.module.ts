import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { LlmModule } from '../llm/llm.module';
import { QueueModule } from '../queue/queue.module';
import { PeriodReviewEntity } from '../review/period-review.entity';
import { KnowledgeController } from './knowledge.controller';
import { KnowledgeService } from './knowledge.service';
import { StrategyKnowledgeEntity } from './strategy-knowledge.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([StrategyKnowledgeEntity, PeriodReviewEntity]),
    QueueModule,
    LlmModule,
  ],
  controllers: [KnowledgeController],
  providers: [KnowledgeService],
  exports: [KnowledgeService],
})
export class KnowledgeModule {}
