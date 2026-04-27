import { Inject, Injectable } from '@nestjs/common';
import IORedis from 'ioredis';

import { REDIS_CONNECTION } from '../queue/queue.constants';
import {
  EnvironmentChangedPayload,
  REALTIME_EVENT_CHANNEL,
  RealtimeEnvelope,
  SignalStatusChangedPayload,
  TradeUpdatedPayload,
} from './realtime.constants';

@Injectable()
export class RealtimePublisherService {
  constructor(@Inject(REDIS_CONNECTION) private readonly redisConnection: IORedis) {}

  async publishSignalStatusChanged(payload: SignalStatusChangedPayload): Promise<void> {
    await this.publish({
      type: 'signal.status_changed',
      payload,
    });
  }

  async publishTradeUpdated(payload: TradeUpdatedPayload): Promise<void> {
    await this.publish({
      type: 'trade.updated',
      payload,
    });
  }

  async publishEnvironmentChanged(payload: EnvironmentChangedPayload): Promise<void> {
    await this.publish({
      type: 'analysis.environment_changed',
      payload,
    });
  }

  private async publish(envelope: RealtimeEnvelope): Promise<void> {
    await this.redisConnection.publish(REALTIME_EVENT_CHANNEL, JSON.stringify(envelope));
  }
}
