import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { MarketCandleEntity } from '../market/market-candle.entity';
import { QueueModule } from '../queue/queue.module';
import { SettingModule } from '../setting/setting.module';
import { TradeExecutionEntity } from '../trade/trade-execution.entity';
import { SignalCandidateEntity } from './signal-candidate.entity';
import { SignalController } from './signal.controller';
import { SignalEventEntity } from './signal-event.entity';
import { SignalLifecycleService } from './signal-lifecycle.service';
import { SignalScoreBreakdownEntity } from './signal-score-breakdown.entity';
import { SignalService } from './signal.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      SignalCandidateEntity,
      SignalEventEntity,
      SignalScoreBreakdownEntity,
      MarketCandleEntity,
      TradeExecutionEntity,
    ]),
    QueueModule,
    SettingModule,
  ],
  controllers: [SignalController],
  providers: [SignalService, SignalLifecycleService],
  exports: [SignalService, SignalLifecycleService],
})
export class SignalModule {}
