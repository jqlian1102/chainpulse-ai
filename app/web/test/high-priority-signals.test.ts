import test from 'node:test';
import assert from 'node:assert/strict';

import {
  getHighPrioritySignalGridClasses,
  getHighPrioritySignalsView,
} from '../src/lib/high-priority-signals.ts';

const sampleSignals = Array.from({ length: 5 }, (_, index) => ({
  signal_uuid: `sig-${index + 1}`,
  symbol: 'BTCUSDT',
  setup_type: 'trend_pullback',
  direction: 'long',
  final_score: '88.2000',
  signal_status: 'watching',
}));

test('returns only the configured preview size while collapsed', () => {
  const view = getHighPrioritySignalsView(sampleSignals, {
    expanded: false,
    previewCount: 3,
  });

  assert.equal(view.visibleItems.length, 3);
  assert.deepEqual(
    view.visibleItems.map((item) => item.signal_uuid),
    ['sig-1', 'sig-2', 'sig-3'],
  );
  assert.equal(view.hiddenCount, 2);
  assert.equal(view.canToggle, true);
});

test('returns all signals after expanding the list', () => {
  const view = getHighPrioritySignalsView(sampleSignals, {
    expanded: true,
    previewCount: 3,
  });

  assert.equal(view.visibleItems.length, 5);
  assert.equal(view.hiddenCount, 0);
  assert.equal(view.canToggle, true);
});

test('does not expose a toggle when the list already fits in the preview window', () => {
  const view = getHighPrioritySignalsView(sampleSignals.slice(0, 2), {
    expanded: false,
    previewCount: 3,
  });

  assert.equal(view.visibleItems.length, 2);
  assert.equal(view.hiddenCount, 0);
  assert.equal(view.canToggle, false);
});

test('uses a compact two-column grid for narrow side panels', () => {
  assert.equal(
    getHighPrioritySignalGridClasses('compact'),
    'grid gap-4 md:grid-cols-2',
  );
});
