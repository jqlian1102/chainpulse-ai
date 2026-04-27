import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import IORedis from 'ioredis';
import { Queue } from 'bullmq';

import {
  ALERT_DISPATCH_QUEUE,
  ALERT_DISPATCH_QUEUE_NAME,
  AlertDispatchJobPayload,
  REDIS_CONNECTION,
  SIGNAL_RECALCULATE_QUEUE,
  SIGNAL_RECALCULATE_QUEUE_NAME,
  SignalRecalculateJobPayload,
  TELEGRAM_SUMMARY_QUEUE,
  TELEGRAM_SUMMARY_QUEUE_NAME,
  TelegramSummaryJobPayload,
  KNOWLEDGE_DISTILL_QUEUE,
  KNOWLEDGE_DISTILL_QUEUE_NAME,
  KnowledgeDistillJobPayload,
  TRADE_REVIEW_QUEUE,
  TRADE_REVIEW_QUEUE_NAME,
  TradeReviewJobPayload,
} from './queue.constants';

@Module({
  providers: [
    {
      provide: REDIS_CONNECTION,
      inject: [ConfigService],
      useFactory: (configService: ConfigService): IORedis => {
        const url = configService.get<string>('REDIS_URL') ?? 'redis://redis:6379';

        return new IORedis(url, {
          maxRetriesPerRequest: null,
        });
      },
    },
    {
      provide: SIGNAL_RECALCULATE_QUEUE,
      inject: [REDIS_CONNECTION],
      useFactory: (connection: IORedis): Queue<SignalRecalculateJobPayload> =>
        new Queue<SignalRecalculateJobPayload>(SIGNAL_RECALCULATE_QUEUE_NAME, {
          connection,
        }),
    },
    {
      provide: ALERT_DISPATCH_QUEUE,
      inject: [REDIS_CONNECTION],
      useFactory: (connection: IORedis): Queue<AlertDispatchJobPayload> =>
        new Queue<AlertDispatchJobPayload>(ALERT_DISPATCH_QUEUE_NAME, {
          connection,
        }),
    },
    {
      provide: TELEGRAM_SUMMARY_QUEUE,
      inject: [REDIS_CONNECTION],
      useFactory: (connection: IORedis): Queue<TelegramSummaryJobPayload> =>
        new Queue<TelegramSummaryJobPayload>(TELEGRAM_SUMMARY_QUEUE_NAME, {
          connection,
        }),
    },
    {
      provide: TRADE_REVIEW_QUEUE,
      inject: [REDIS_CONNECTION],
      useFactory: (connection: IORedis): Queue<TradeReviewJobPayload> =>
        new Queue<TradeReviewJobPayload>(TRADE_REVIEW_QUEUE_NAME, {
          connection,
        }),
    },
    {
      provide: KNOWLEDGE_DISTILL_QUEUE,
      inject: [REDIS_CONNECTION],
      useFactory: (connection: IORedis): Queue<KnowledgeDistillJobPayload> =>
        new Queue<KnowledgeDistillJobPayload>(KNOWLEDGE_DISTILL_QUEUE_NAME, {
          connection,
        }),
    },
  ],
  exports: [
    REDIS_CONNECTION,
    SIGNAL_RECALCULATE_QUEUE,
    ALERT_DISPATCH_QUEUE,
    TELEGRAM_SUMMARY_QUEUE,
    TRADE_REVIEW_QUEUE,
    KNOWLEDGE_DISTILL_QUEUE,
  ],
})
export class QueueModule {}
