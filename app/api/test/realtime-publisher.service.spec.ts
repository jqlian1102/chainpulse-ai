import IORedis from 'ioredis';

import {
  REALTIME_EVENT_CHANNEL,
  RealtimeEnvelope,
} from '../src/modules/realtime/realtime.constants';
import { RealtimePublisherService } from '../src/modules/realtime/realtime-publisher.service';

describe('RealtimePublisherService', () => {
  it('publishes signal status events onto the shared Redis channel', async () => {
    const publish = jest.fn().mockResolvedValue(1);
    const service = new RealtimePublisherService({
      publish,
    } as unknown as IORedis);

    await service.publishSignalStatusChanged({
      signal_uuid: 'sig_001',
      from_status: 'watching',
      to_status: 'triggered',
      timestamp: '2026-04-09T12:00:00.000Z',
    });

    expect(publish).toHaveBeenCalledWith(
      REALTIME_EVENT_CHANNEL,
      JSON.stringify({
        type: 'signal.status_changed',
        payload: {
          signal_uuid: 'sig_001',
          from_status: 'watching',
          to_status: 'triggered',
          timestamp: '2026-04-09T12:00:00.000Z',
        },
      } satisfies RealtimeEnvelope),
    );
  });
});
