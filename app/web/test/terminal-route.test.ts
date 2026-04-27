import test from 'node:test';
import assert from 'node:assert/strict';
import { access, readFile } from 'node:fs/promises';

test('ships the terminal route entrypoint', async () => {
  const pagePath = new URL('../src/app/terminal/page.tsx', import.meta.url);

  await assert.doesNotReject(async () => access(pagePath));
});

test('exposes the terminal link in the primary navigation', async () => {
  const navPath = new URL('../src/components/nav-links.tsx', import.meta.url);
  const source = await readFile(navPath, 'utf8');

  assert.match(source, /href:\s*'\/terminal'/);
  assert.match(source, /label:\s*'图表终端'/);
});
