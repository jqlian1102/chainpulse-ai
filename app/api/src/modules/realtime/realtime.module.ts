import { Global, Module } from '@nestjs/common';

import { QueueModule } from '../queue/queue.module';
import { RealtimeGateway } from './realtime.gateway';
import { RealtimePublisherService } from './realtime-publisher.service';
import { RealtimeRelayService } from './realtime-relay.service';

@Global()
@Module({
  imports: [QueueModule],
  providers: [RealtimeGateway, RealtimePublisherService, RealtimeRelayService],
  exports: [RealtimePublisherService],
})
export class RealtimeModule {}
