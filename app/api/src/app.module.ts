import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { resolve } from 'path';

import { BearerAuthGuard } from './common/guards/bearer-auth.guard';
import { AlertEntity } from './modules/alert/alert.entity';
import { AlertModule } from './modules/alert/alert.module';
import { AnalysisModule } from './modules/analysis/analysis.module';
import { EnvironmentSnapshotEntity } from './modules/analysis/entities/environment-snapshot.entity';
import { IndicatorSnapshotEntity } from './modules/analysis/entities/indicator-snapshot.entity';
import { StructureSnapshotEntity } from './modules/analysis/entities/structure-snapshot.entity';
import { ChatMessageEntity } from './modules/chat/entities/chat-message.entity';
import { ChatSessionEntity } from './modules/chat/entities/chat-session.entity';
import { ChatModule } from './modules/chat/chat.module';
import { HealthModule } from './modules/health/health.module';
import { JobsModule } from './modules/jobs/jobs.module';
import { StrategyKnowledgeEntity } from './modules/knowledge/strategy-knowledge.entity';
import { KnowledgeModule } from './modules/knowledge/knowledge.module';
import { LlmRunEntity } from './modules/llm/llm-run.entity';
import { LlmModule } from './modules/llm/llm.module';
import { MarketModule } from './modules/market/market.module';
import { MarketCandleEntity } from './modules/market/market-candle.entity';
import { ReviewModule } from './modules/review/review.module';
import { PeriodReviewEntity } from './modules/review/period-review.entity';
import { RealtimeModule } from './modules/realtime/realtime.module';
import { TradeReviewEntity } from './modules/review/trade-review.entity';
import { SignalCandidateEntity } from './modules/signal/signal-candidate.entity';
import { SignalEventEntity } from './modules/signal/signal-event.entity';
import { SignalScoreBreakdownEntity } from './modules/signal/signal-score-breakdown.entity';
import { SignalModule } from './modules/signal/signal.module';
import { SymbolEntity } from './modules/symbol/symbol.entity';
import { SymbolModule } from './modules/symbol/symbol.module';
import { SettingEntity } from './modules/setting/setting.entity';
import { SettingModule } from './modules/setting/setting.module';
import { TradeExecutionEntity } from './modules/trade/trade-execution.entity';
import { TradeModule } from './modules/trade/trade.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      // Support both "run from repo root" and "run from app/api" local workflows.
      envFilePath: [resolve(process.cwd(), '.env'), resolve(__dirname, '../../../.env')],
    }),
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        type: 'postgres' as const,
        url:
          configService.get<string>('DATABASE_URL') ??
          'postgresql://agent:change_me@postgres:5432/btc_agent',
        entities: [
          SymbolEntity,
          MarketCandleEntity,
          IndicatorSnapshotEntity,
          StructureSnapshotEntity,
          EnvironmentSnapshotEntity,
          SignalCandidateEntity,
          SignalEventEntity,
          SignalScoreBreakdownEntity,
          AlertEntity,
          LlmRunEntity,
          StrategyKnowledgeEntity,
          SettingEntity,
          TradeExecutionEntity,
          TradeReviewEntity,
          PeriodReviewEntity,
          ChatSessionEntity,
          ChatMessageEntity,
        ],
        synchronize: false,
        autoLoadEntities: true,
      }),
    }),
    HealthModule,
    SymbolModule,
    MarketModule,
    AnalysisModule,
    ChatModule,
    SignalModule,
    AlertModule,
    JobsModule,
    KnowledgeModule,
    LlmModule,
    SettingModule,
    TradeModule,
    ReviewModule,
    RealtimeModule,
  ],
  providers: [
    {
      provide: APP_GUARD,
      useClass: BearerAuthGuard,
    },
  ],
})
export class AppModule {}
