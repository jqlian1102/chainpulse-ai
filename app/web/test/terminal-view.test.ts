import test from 'node:test';
import assert from 'node:assert/strict';

import {
  buildTradingViewWidgetOptions,
  buildTerminalOverlaySummary,
  pickPrimaryTerminalSignal,
  resolveTradingViewInterval,
  resolveTradingViewSymbol,
} from '../src/lib/terminal-view.ts';

const sampleSignals = [
  {
    signal_uuid: 'sig-1',
    symbol: 'BTCUSDT',
    setup_type: 'trend_pullback',
    direction: 'long',
    environment_label: 'uptrend_strong',
    final_score: '82.1000',
    rule_score: '78.0000',
    llm_score: '88.0000',
    position_hint: 'medium',
    signal_status: 'watching',
    created_at: '2026-04-09T12:10:00.000Z',
    entry_zone_low: '84200.0000',
    entry_zone_high: '84400.0000',
    stop_loss: '83880.0000',
    take_profit_1: '84920.0000',
    take_profit_2: '85640.0000',
  },
  {
    signal_uuid: 'sig-2',
    symbol: 'BTCUSDT',
    setup_type: 'breakout_confirm',
    direction: 'long',
    environment_label: 'uptrend_strong',
    final_score: '76.1000',
    rule_score: '72.0000',
    llm_score: '82.0000',
    position_hint: 'light',
    signal_status: 'triggered',
    created_at: '2026-04-09T12:20:00.000Z',
    entry_zone_low: '84600.0000',
    entry_zone_high: '84750.0000',
    stop_loss: '84220.0000',
    take_profit_1: '85380.0000',
    take_profit_2: '86120.0000',
  },
] as const;

test('prefers the first filtered terminal signal when a strategy is active', () => {
  const signal = pickPrimaryTerminalSignal(sampleSignals, 'breakout_confirm');

  assert.equal(signal?.signal_uuid, 'sig-2');
});

test('keeps only enabled overlay groups in the terminal summary', () => {
  const summary = buildTerminalOverlaySummary(
    [
      { id: 'a', label: 'Entry', kind: 'entry', low: '1', high: '2' },
      { id: 'b', label: 'Support', kind: 'support', low: '3', high: '4' },
      { id: 'c', label: 'Take Profit 1', kind: 'target', low: '5', high: null },
    ],
    {
      signals: true,
      structure: false,
      context: true,
    },
  );

  assert.deepEqual(summary.visibleLevels.map((item) => item.id), ['a', 'c']);
  assert.equal(summary.signalCount, 2);
  assert.equal(summary.structureCount, 1);
});

test('maps internal timeframe labels to tradingview intervals', () => {
  assert.equal(resolveTradingViewInterval('4h'), '240');
  assert.equal(resolveTradingViewInterval('15m'), '15');
});

test('maps perp symbols to the tradingview futures suffix', () => {
  assert.equal(
    resolveTradingViewSymbol({
      symbol: 'BTCUSDT',
      market_type: 'perp',
    }),
    'BINANCE:BTCUSDT.P',
  );
});

test('uses an explicit widget frame instead of autosize for the terminal chart', () => {
  const options = buildTradingViewWidgetOptions({
    symbol: 'BINANCE:BTCUSDT.P',
    interval: '15',
    containerId: 'terminal-chart',
  });

  assert.equal(options.autosize, false);
  assert.equal(options.width, '100%');
  assert.equal(options.height, 720);
});
