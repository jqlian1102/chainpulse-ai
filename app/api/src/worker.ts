import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { Queue, Worker } from 'bullmq';
import IORedis from 'ioredis';

import { AppModule } from './app.module';
import { AlertService } from './modules/alert/alert.service';
import { TelegramSummaryProcessor } from './modules/alert/telegram-summary.processor';
import { AnalysisClient } from './modules/analysis/analysis.client';
import { AnalysisService } from './modules/analysis/analysis.service';
import { KnowledgeProcessor } from './modules/knowledge/knowledge.processor';
import { KnowledgeService } from './modules/knowledge/knowledge.service';
import {
  ALERT_DISPATCH_QUEUE_NAME,
  AlertDispatchJobPayload,
  KNOWLEDGE_DISTILL_QUEUE_NAME,
  KnowledgeDistillJobPayload,
  REDIS_CONNECTION,
  SIGNAL_RECALCULATE_QUEUE_NAME,
  SignalRecalculateJobPayload,
  TELEGRAM_SUMMARY_QUEUE,
  TELEGRAM_SUMMARY_QUEUE_NAME,
  TelegramSummaryJobPayload,
  TRADE_REVIEW_QUEUE_NAME,
  TradeReviewJobPayload,
} from './modules/queue/queue.constants';
import { ReviewService } from './modules/review/review.service';
import { RealtimePublisherService } from './modules/realtime/realtime-publisher.service';
import { ReviewTradeProcessor } from './modules/review/review-trade.processor';
import { SettingService } from './modules/setting/setting.service';
import { SignalLifecycleService } from './modules/signal/signal-lifecycle.service';
import { SignalRecalculateProcessor } from './modules/signal/signal-recalculate.processor';

export async function bootstrapWorker(): Promise<void> {
  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: ['error', 'warn'],
  });
  const configService = app.get(ConfigService);
  const connectionFromModule = app.get<IORedis>(REDIS_CONNECTION);
  const analysisClient = app.get(AnalysisClient, {
    strict: false,
  });
  const analysisService = app.get(AnalysisService, {
    strict: false,
  });
  const alertService = app.get(AlertService, {
    strict: false,
  });
  const reviewService = app.get(ReviewService, {
    strict: false,
  });
  const signalLifecycleService = app.get(SignalLifecycleService, {
    strict: false,
  });
  const knowledgeService = app.get(KnowledgeService, {
    strict: false,
  });
  const realtimePublisher = app.get(RealtimePublisherService, {
    strict: false,
  });
  const settingService = app.get(SettingService, {
    strict: false,
  });
  const signalProcessor = new SignalRecalculateProcessor(
    analysisClient,
    settingService,
    alertService,
    realtimePublisher,
  );
  const reviewProcessor = new ReviewTradeProcessor(reviewService);
  const knowledgeProcessor = new KnowledgeProcessor(knowledgeService);
  const telegramSummaryProcessor = new TelegramSummaryProcessor(
    analysisService,
    alertService,
    settingService,
  );
  const redisUrl = configService.get<string>('REDIS_URL') ?? 'redis://redis:6379';
  const connection = connectionFromModule ?? new IORedis(redisUrl, {
    maxRetriesPerRequest: null,
  });
  const signalWorker = new Worker<SignalRecalculateJobPayload>(
    SIGNAL_RECALCULATE_QUEUE_NAME,
    async (job) => signalProcessor.process(job.data),
    {
      connection,
    },
  );
  const alertWorker = new Worker<AlertDispatchJobPayload>(
    ALERT_DISPATCH_QUEUE_NAME,
    async (job) => alertService.processDispatchJob(job.data),
    {
      connection,
    },
  );
  const reviewWorker = new Worker<TradeReviewJobPayload>(
    TRADE_REVIEW_QUEUE_NAME,
    async (job) => reviewProcessor.process(job.data),
    {
      connection,
    },
  );
  const knowledgeWorker = new Worker<KnowledgeDistillJobPayload>(
    KNOWLEDGE_DISTILL_QUEUE_NAME,
    async (job) => knowledgeProcessor.process(job.data),
    {
      connection,
    },
  );
  const summaryWorker = new Worker<TelegramSummaryJobPayload>(
    TELEGRAM_SUMMARY_QUEUE_NAME,
    async (job) => {
      process.stdout.write(
        `[telegram.summary] processing job ${String(job.id)} (reason=${job.data.reason})\n`,
      );
      await telegramSummaryProcessor.process();
      process.stdout.write(`[telegram.summary] completed job ${String(job.id)}\n`);
    },
    {
      connection,
    },
  );
  summaryWorker.on('failed', (job, error) => {
    const jobId = job?.id ? String(job.id) : 'unknown';
    process.stderr.write(`[telegram.summary] failed job ${jobId}: ${error.message}\n`);
  });

  const summaryQueue = app.get<Queue<TelegramSummaryJobPayload>>(TELEGRAM_SUMMARY_QUEUE);
  await summaryQueue.add(
    'telegram.summary',
    { reason: 'scheduled' },
    {
      repeat: {
        pattern: '0 0,4,8,12,16,20 * * *',
        tz: 'Asia/Shanghai',
      },
    },
  );

  process.stdout.write(
    'ChainPulse AI worker booted. Listening for signal recalculation, alert dispatch, trade review, and knowledge distill jobs.\n',
  );

  const lifecycleIntervalMs = Number(
    configService.get<string>('SIGNAL_LIFECYCLE_INTERVAL_MS') ?? '60000',
  );
  // 先用 worker 内部定时轮询跑最小生命周期闭环，后续可以平滑迁移到 repeatable BullMQ job。
  const lifecycleTimer = setInterval(() => {
    void signalLifecycleService.runMaintenanceCycle().then((result) => {
      if (result.triggered > 0 || result.closed > 0 || result.expired > 0) {
        process.stdout.write(
          `Signal lifecycle maintenance: triggered=${result.triggered}, closed=${result.closed}, expired=${result.expired}\n`,
        );
      }
    });
    void alertService.enqueuePendingSignalPushes().then((summary) => {
      if (summary.checked > 0 || summary.queued > 0) {
        process.stdout.write(
          `Signal push sweep: checked=${summary.checked}, queued=${summary.queued} scored/judged signal(s) for Telegram eligibility checks.\n`,
        );
      }
    });
  }, lifecycleIntervalMs);
  lifecycleTimer.unref();

  const shutdown = async (): Promise<void> => {
    clearInterval(lifecycleTimer);
    await knowledgeWorker.close();
    await summaryWorker.close();
    await reviewWorker.close();
    await alertWorker.close();
    await signalWorker.close();
    await connection.quit();
    await app.close();
  };

  process.once('SIGINT', () => {
    void shutdown();
  });
  process.once('SIGTERM', () => {
    void shutdown();
  });

  await new Promise<void>(() => undefined);
}

if (require.main === module) {
  void bootstrapWorker();
}
