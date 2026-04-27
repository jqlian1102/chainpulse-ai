import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { LlmModule } from '../llm/llm.module';
import { QueueModule } from '../queue/queue.module';
import { SettingModule } from '../setting/setting.module';
import { SignalCandidateEntity } from '../signal/signal-candidate.entity';
import { SignalEventEntity } from '../signal/signal-event.entity';
import { AlertEntity } from './alert.entity';
import { AlertService } from './alert.service';
import { TelegramClient } from './telegram.client';

@Module({
  imports: [
    TypeOrmModule.forFeature([AlertEntity, SignalCandidateEntity, SignalEventEntity]),
    QueueModule,
    LlmModule,
    SettingModule,
  ],
  providers: [TelegramClient, AlertService],
  exports: [AlertService],
})
export class AlertModule {}
