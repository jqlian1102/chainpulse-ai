import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('web development script uses webpack instead of turbopack', async () => {
  const packageJsonPath = new URL('../package.json', import.meta.url);
  const packageJson = JSON.parse(await readFile(packageJsonPath, 'utf8')) as {
    scripts?: Record<string, string>;
  };

  assert.equal(
    packageJson.scripts?.dev,
    'next dev --webpack',
    'the local web dev server should avoid Turbopack because it crashes on app pages in this repo',
  );
});
