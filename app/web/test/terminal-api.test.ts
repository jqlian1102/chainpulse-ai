import test from 'node:test';
import assert from 'node:assert/strict';

import {
  buildTerminalSnapshotCacheKey,
  buildTerminalSnapshotParams,
} from '../src/lib/terminal-api.ts';

test('builds a stable cache key for terminal snapshot requests', () => {
  assert.equal(
    buildTerminalSnapshotCacheKey({
      symbol: 'BTCUSDT',
      timeframe: '15m',
      strategy: 'trend_pullback',
    }),
    'analysis:terminal:strategy=trend_pullback&symbol=BTCUSDT&timeframe=15m',
  );
});

test('omits empty terminal snapshot params from the request query', () => {
  assert.deepEqual(
    buildTerminalSnapshotParams({
      symbol: 'ETHUSDT',
      timeframe: '',
      strategy: undefined,
    }),
    {
      symbol: 'ETHUSDT',
    },
  );
});
