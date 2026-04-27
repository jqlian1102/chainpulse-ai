import {
  Inject,
  Injectable,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import IORedis from 'ioredis';

import { REDIS_CONNECTION } from '../queue/queue.constants';
import { REALTIME_EVENT_CHANNEL, RealtimeEnvelope } from './realtime.constants';
import { RealtimeGateway } from './realtime.gateway';

@Injectable()
export class RealtimeRelayService implements OnModuleInit, OnModuleDestroy {
  private subscriber?: IORedis;

  constructor(
    @Inject(REDIS_CONNECTION) private readonly redisConnection: IORedis,
    private readonly realtimeGateway: RealtimeGateway,
  ) {}

  async onModuleInit(): Promise<void> {
    this.subscriber = this.redisConnection.duplicate();
    await this.subscriber.subscribe(REALTIME_EVENT_CHANNEL);
    this.subscriber.on('message', (channel, message) => {
      if (channel !== REALTIME_EVENT_CHANNEL) {
        return;
      }

      const envelope = this.parseEnvelope(message);

      if (!envelope) {
        return;
      }

      this.realtimeGateway.emitEvent(envelope);
    });
  }

  async onModuleDestroy(): Promise<void> {
    if (!this.subscriber) {
      return;
    }

    await this.subscriber.unsubscribe(REALTIME_EVENT_CHANNEL);
    await this.subscriber.quit();
    this.subscriber = undefined;
  }

  private parseEnvelope(message: string): RealtimeEnvelope | null {
    try {
      const parsed = JSON.parse(message) as RealtimeEnvelope;

      if (!parsed || typeof parsed !== 'object' || typeof parsed.type !== 'string') {
        return null;
      }

      return parsed;
    } catch {
      return null;
    }
  }
}
