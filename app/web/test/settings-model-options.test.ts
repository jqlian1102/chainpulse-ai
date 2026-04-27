import test from 'node:test';
import assert from 'node:assert/strict';

import { buildModelOptions } from '../src/lib/settings-model-options.ts';

test('deduplicates repeated static model options while preserving order', () => {
  const options = buildModelOptions('qwen3.5-122b-a10b', [
    'qwen3.5-122b-a10b',
    'qwen3.5-122b-a10b',
    'glm-5',
  ]);

  assert.deepEqual(options, ['qwen3.5-122b-a10b', 'glm-5']);
});

test('prepends an unknown current model only once', () => {
  const options = buildModelOptions('custom-model', [
    'qwen3.5-122b-a10b',
    'qwen3.5-122b-a10b',
    'glm-5',
  ]);

  assert.deepEqual(options, ['custom-model', 'qwen3.5-122b-a10b', 'glm-5']);
});

test('includes the empty placeholder when no model is selected', () => {
  const options = buildModelOptions('', ['qwen3.5-122b-a10b', 'glm-5']);

  assert.deepEqual(options, ['', 'qwen3.5-122b-a10b', 'glm-5']);
});
