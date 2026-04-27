import test from 'node:test';
import assert from 'node:assert/strict';

import { createReadCache } from '../src/lib/read-cache.ts';

test('reuses cached values within the ttl window', async () => {
  const cache = createReadCache(5_000);
  let calls = 0;

  const first = await cache.get('settings', async () => {
    calls += 1;
    return { ok: true, seq: calls };
  });
  const second = await cache.get('settings', async () => {
    calls += 1;
    return { ok: true, seq: calls };
  });

  assert.equal(calls, 1);
  assert.deepEqual(first, second);
});

test('supports forced fresh reloads', async () => {
  const cache = createReadCache(5_000);
  let calls = 0;

  await cache.get('settings', async () => {
    calls += 1;
    return { seq: calls };
  });
  const fresh = await cache.get(
    'settings',
    async () => {
      calls += 1;
      return { seq: calls };
    },
    { fresh: true },
  );

  assert.equal(calls, 2);
  assert.deepEqual(fresh, { seq: 2 });
});

test('invalidates groups by prefix', async () => {
  const cache = createReadCache(5_000);
  let calls = 0;

  await cache.get('signals:overview:symbol=BTCUSDT', async () => {
    calls += 1;
    return { seq: calls };
  });
  cache.invalidateByPrefix('signals:overview:');
  const next = await cache.get('signals:overview:symbol=BTCUSDT', async () => {
    calls += 1;
    return { seq: calls };
  });

  assert.equal(calls, 2);
  assert.deepEqual(next, { seq: 2 });
});
