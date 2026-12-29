import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('analytics preserves missing result metrics as chart gaps instead of zero values', async () => {
  const source = await readFile(new URL('../src/components/analytics.js', import.meta.url), 'utf8');
  assert.match(source, /map\\(result => metric\\(result\\.net_wpm\\)\\)/);
  assert.match(source, /map\\(result => metric\\(result\\.accuracy\\)\\)/);
  assert.match(source, /Missing metrics stay as gaps/);
  assert.doesNotMatch(source, /metric\\(x\\.net_wpm\\)\\s*\\?\\?\\s*0/);
  assert.doesNotMatch(source, /metric\\(x\\.accuracy\\)\\s*\\?\\?\\s*0/);
});

test('result history and report detail normalize D1 UTC timestamps before formatting', async () => {
  const history = await readFile(new URL('../src/components/results.js', import.meta.url), 'utf8');
  const detail = await readFile(new URL('../src/components/result-detail.js', import.meta.url), 'utf8');
  assert.match(history, /raw\\.replace\\(' ', 'T'\\)\\+'Z'/);
  assert.match(history, /dateValue\\(right\\.created_at\\)-dateValue\\(left\\.created_at\\)/);
  assert.match(detail, /raw\\.replace\\(' ', 'T'\\)\\+'Z'/);
  assert.equal(history.includes('\\\\d'), false);
  assert.equal(detail.includes('\\\\d'), false);
});

test('analytics parses D1 UTC timestamps consistently across browser date parsers', async () => {
  const source = await readFile(new URL('../src/components/analytics.js', import.meta.url), 'utf8');
  assert.match(source, /raw\\.replace\\(' ', 'T'\\) \\+ 'Z'/);
  assert.equal(source.includes('\\\\d'), false);
  assert.match(source, /dateValue\\(left\\.created_at\\) - dateValue\\(right\\.created_at\\)/);
  assert.match(source, /const timestamp = dateValue\\(result\\.created_at\\)/);
});
