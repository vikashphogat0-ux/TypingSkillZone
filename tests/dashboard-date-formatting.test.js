import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('dashboard date labels and relative activity use normalized D1 timestamps', async () => {
  const source = await readFile(new URL('../src/components/dashboard.js', import.meta.url), 'utf8');
  assert.match(source, /const dateLabel = value => \{\s*const timestamp = dateValue\(value\)/);
  assert.match(source, /const relativeTime = value => \{\s*const timestamp = dateValue\(value\)/);
  assert.match(source, /raw\.replace\(' ', 'T'\) \+ 'Z'/);
});
