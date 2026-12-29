import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('analytics preserves missing result metrics as chart gaps instead of zero values', async () => {
  const source = await readFile(new URL('../src/components/analytics.js', import.meta.url), 'utf8');
  assert.match(source, /map\(result => metric\(result\.net_wpm\)\)/);
  assert.match(source, /map\(result => metric\(result\.accuracy\)\)/);
  assert.match(source, /Missing metrics stay as gaps/);
  assert.doesNotMatch(source, /metric\(x\.net_wpm\)\s*\?\?\s*0/);
  assert.doesNotMatch(source, /metric\(x\.accuracy\)\s*\?\?\s*0/);
});

test('analytics parses D1 UTC timestamps consistently across browser date parsers', async () => {
  const source = await readFile(new URL('../src/components/analytics.js', import.meta.url), 'utf8');
  assert.match(source, /raw\.replace\(' ', 'T'\) \+ 'Z'/);
  assert.equal(source.includes('\\\\d'), false);
  assert.match(source, /dateValue\(left\.created_at\) - dateValue\(right\.created_at\)/);
  assert.match(source, /const timestamp = dateValue\(result\.created_at\)/);
});
