import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('analytics preserves missing result metrics as chart gaps instead of zero values', async () => {
  const source = await readFile(new URL('../src/components/analytics.js', import.meta.url), 'utf8');
  assert.ok(source.includes('map(result => metric(result.net_wpm))'));
  assert.ok(source.includes('map(result => metric(result.accuracy))'));
  assert.ok(source.includes('Missing metrics stay as gaps'));
  assert.ok(!source.includes('metric(x.net_wpm) ?? 0'));
  assert.ok(!source.includes('metric(x.accuracy) ?? 0'));
});

test('result history and report detail normalize D1 UTC timestamps before formatting', async () => {
  const history = await readFile(new URL('../src/components/results.js', import.meta.url), 'utf8');
  const detail = await readFile(new URL('../src/components/result-detail.js', import.meta.url), 'utf8');
  assert.ok(history.includes("raw.replace(' ','T')+'Z'"));
  assert.ok(history.includes('dateValue(right.created_at)-dateValue(left.created_at)'));
  assert.ok(detail.includes("raw.replace(' ','T')+'Z'"));
});

test('analytics normalizes D1 UTC timestamps before sorting and bucketing', async () => {
  const source = await readFile(new URL('../src/components/analytics.js', import.meta.url), 'utf8');
  assert.ok(source.includes("raw.replace(' ', 'T') + 'Z'"));
  assert.ok(source.includes('dateValue(left.created_at) - dateValue(right.created_at)'));
  assert.ok(source.includes('const timestamp = dateValue(result.created_at)'));
});
