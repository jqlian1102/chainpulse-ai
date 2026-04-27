import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { KnowledgeModule } from '../knowledge/knowledge.module';
import { LlmModule } from '../llm/llm.module';
import { QueueModule } from '../queue/queue.module';
import { SignalCandidateEntity } from '../signal/signal-candidate.entity';
import { TradeExecutionEntity } from '../trade/trade-execution.entity';
import { PeriodReviewEntity } from './period-review.entity';
import { ReviewController } from './review.controller';
import { ReviewService } from './review.service';
import { TradeReviewEntity } from './trade-review.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      TradeReviewEntity,
      PeriodReviewEntity,
      TradeExecutionEntity,
      SignalCandidateEntity,
    ]),
    QueueModule,
    LlmModule,
    KnowledgeModule,
  ],
  controllers: [ReviewController],
  providers: [ReviewService],
  exports: [ReviewService],
})
export class ReviewModule {}
