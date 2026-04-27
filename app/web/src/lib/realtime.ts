'use client';

import { io, Socket } from 'socket.io-client';

export interface SignalStatusChangedEvent {
  signal_uuid: string;
  from_status: string | null;
  to_status: string;
  timestamp: string;
}

export interface TradeUpdatedEvent {
  trade_uuid: string;
  result_label: string;
  pnl_percent: string | null;
}

export interface EnvironmentChangedEvent {
  symbol: string;
  old_label: string | null;
  new_label: string;
  timestamp: string;
}

type RealtimeEventMap = {
  'signal.status_changed': SignalStatusChangedEvent;
  'trade.updated': TradeUpdatedEvent;
  'analysis.environment_changed': EnvironmentChangedEvent;
};

let sharedSocket: Socket | null = null;

export function subscribeRealtimeEvent<TEvent extends keyof RealtimeEventMap>(
  event: TEvent,
  handler: (payload: RealtimeEventMap[TEvent]) => void,
): () => void {
  const socket = getRealtimeSocket();
  const transport = socket as {
    on: (eventName: string, listener: (...args: unknown[]) => void) => void;
    off: (eventName: string, listener: (...args: unknown[]) => void) => void;
  };
  const listener = handler as (...args: unknown[]) => void;

  transport.on(event, listener);

  return () => {
    transport.off(event, listener);
  };
}

function getRealtimeSocket(): Socket {
  if (sharedSocket) {
    return sharedSocket;
  }

  sharedSocket = io(resolveRealtimeBaseUrl(), {
    autoConnect: true,
    auth: {
      token: readPublicApiToken(),
    },
  });

  return sharedSocket;
}

function resolveRealtimeBaseUrl(): string {
  const apiBaseUrl = process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:4000/api/v1';

  try {
    return new URL(apiBaseUrl).origin;
  } catch {
    return 'http://localhost:4000';
  }
}

function readPublicApiToken(): string {
  return (
    process.env.NEXT_PUBLIC_API_AUTH_TOKEN ??
    process.env.NEXT_PUBLIC_JWT_SECRET ??
    // Keep this fallback aligned with app/api/src/common/auth/test-token.ts.
    'btc-agent-local-test-token'
  );
}
