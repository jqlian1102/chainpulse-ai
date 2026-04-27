import {
  OnGatewayConnection,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';

import { FIXED_TEST_BEARER_TOKEN } from '../../common/auth/test-token';
import { RealtimeEnvelope } from './realtime.constants';

@WebSocketGateway({
  cors: {
    origin: (
      process.env.CORS_ALLOWED_ORIGINS ?? 'http://localhost:3000,http://127.0.0.1:3000'
    )
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean),
    credentials: true,
  },
})
export class RealtimeGateway implements OnGatewayConnection {
  @WebSocketServer()
  private server?: Server;

  handleConnection(client: Socket): void {
    const token = this.readHandshakeToken(client);

    if (token !== this.getExpectedToken()) {
      client.disconnect(true);
    }
  }

  emitEvent(envelope: RealtimeEnvelope): void {
    this.server?.emit(envelope.type, envelope.payload);
  }

  private readHandshakeToken(client: Socket): string | null {
    const authToken =
      typeof client.handshake.auth.token === 'string' ? client.handshake.auth.token : null;
    const headerValue = client.handshake.headers.authorization;
    const headerToken =
      typeof headerValue === 'string' && headerValue.startsWith('Bearer ')
        ? headerValue.slice('Bearer '.length).trim()
        : null;

    return authToken ?? headerToken;
  }

  private getExpectedToken(): string {
    return process.env.API_AUTH_TOKEN || process.env.JWT_SECRET || FIXED_TEST_BEARER_TOKEN;
  }
}
