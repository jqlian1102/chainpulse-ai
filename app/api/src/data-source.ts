import { config as loadEnv } from 'dotenv';
import { resolve } from 'path';
import 'reflect-metadata';
import { DataSource } from 'typeorm';

import { AlertEntity } from './modules/alert/alert.entity';
import { EnvironmentSnapshotEntity } from './modules/analysis/entities/environment-snapshot.entity';
import { IndicatorSnapshotEntity } from './modules/analysis/entities/indicator-snapshot.entity';
import { StructureSnapshotEntity } from './modules/analysis/entities/structure-snapshot.entity';
import { ChatMessageEntity } from './modules/chat/entities/chat-message.entity';
import { ChatSessionEntity } from './modules/chat/entities/chat-session.entity';
import { StrategyKnowledgeEntity } from './modules/knowledge/strategy-knowledge.entity';
import { LlmRunEntity } from './modules/llm/llm-run.entity';
import { MarketCandleEntity } from './modules/market/market-candle.entity';
import { PeriodReviewEntity } from './modules/review/period-review.entity';
import { TradeReviewEntity } from './modules/review/trade-review.entity';
import { SettingEntity } from './modules/setting/setting.entity';
import { SignalCandidateEntity } from './modules/signal/signal-candidate.entity';
import { SignalEventEntity } from './modules/signal/signal-event.entity';
import { SignalScoreBreakdownEntity } from './modules/signal/signal-score-breakdown.entity';
import { SymbolEntity } from './modules/symbol/symbol.entity';
import { TradeExecutionEntity } from './modules/trade/trade-execution.entity';

loadEnv({ path: resolve(process.cwd(), '.env') });
loadEnv({ path: resolve(__dirname, '../../../.env') });

export default new DataSource({
  type: 'postgres',
  url: process.env.DATABASE_URL ?? 'postgresql://agent:change_me@postgres:5432/btc_agent',
  synchronize: false,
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
  migrations: ['src/migrations/*.ts'],
});
