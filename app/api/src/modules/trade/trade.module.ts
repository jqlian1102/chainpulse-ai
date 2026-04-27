import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { QueueModule } from '../queue/queue.module';
import { SettingModule } from '../setting/setting.module';
import { SignalCandidateEntity } from '../signal/signal-candidate.entity';
import { SignalEventEntity } from '../signal/signal-event.entity';
import { TradeController } from './trade.controller';
import { TradeExecutionEntity } from './trade-execution.entity';
import { TradeService } from './trade.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([TradeExecutionEntity, SignalCandidateEntity, SignalEventEntity]),
    QueueModule,
    SettingModule,
  ],
  controllers: [TradeController],
  providers: [TradeService],
  exports: [TradeService],
})
export class TradeModule {}
