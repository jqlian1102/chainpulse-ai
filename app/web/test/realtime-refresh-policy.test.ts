import test from 'node:test';
import assert from 'node:assert/strict';

import {
  shouldRefreshForRealtimeEvent,
  type RealtimeRefreshEvent,
  type RealtimeRefreshScope,
} from '../src/lib/realtime-refresh-policy.ts';

function expectPolicy(
  scope: RealtimeRefreshScope,
  event: RealtimeRefreshEvent,
  expected: boolean,
  options?: {
    activeSymbol?: string;
    eventSymbol?: string | null;
  },
): void {
  assert.equal(
    shouldRefreshForRealtimeEvent(scope, event, options),
    expected,
    `${scope} should ${expected ? '' : 'not '}refresh for ${event}`,
  );
}

test('dashboard keeps realtime refresh enabled for all event types', () => {
  expectPolicy('dashboard', 'signal.status_changed', true);
  expectPolicy('dashboard', 'trade.updated', true);
  expectPolicy('dashboard', 'analysis.environment_changed', true, {
    eventSymbol: 'BTCUSDT',
  });
});

test('non-root pages ignore high-frequency signal status events', () => {
  expectPolicy('signals', 'signal.status_changed', false);
  expectPolicy('diagnostics', 'signal.status_changed', false);
  expectPolicy('symbol-detail', 'signal.status_changed', false, {
    activeSymbol: 'BTCUSDT',
  });
});

test('non-root pages ignore background environment and trade updates too', () => {
  expectPolicy('signals', 'analysis.environment_changed', false, {
    activeSymbol: '',
    eventSymbol: 'BTCUSDT',
  });
  expectPolicy('diagnostics', 'analysis.environment_changed', false, {
    eventSymbol: 'BTCUSDT',
  });
  expectPolicy('symbol-detail', 'analysis.environment_changed', false, {
    activeSymbol: 'BTCUSDT',
    eventSymbol: 'BTCUSDT',
  });
  expectPolicy('signals', 'trade.updated', false);
  expectPolicy('diagnostics', 'trade.updated', false);
});
