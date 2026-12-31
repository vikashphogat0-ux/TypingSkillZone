import test from 'node:test';
import assert from 'node:assert/strict';
import { parseFormatterConfig, wrapLine } from '../src/components/passage-pdf.js';

test('PDF formatter accepts only plain object configurations', () => {
  assert.deepEqual(parseFormatterConfig(null), {});
  assert.deepEqual(parseFormatterConfig('null'), {});
  assert.deepEqual(parseFormatterConfig('[]'), {});
  assert.deepEqual(parseFormatterConfig('not-json'), {});
  assert.deepEqual(parseFormatterConfig('{"fontSize":12}'), { fontSize: 12 });
  assert.deepEqual(parseFormatterConfig({ fontSize: 14 }), { fontSize: 14 });
});

test('PDF line wrapping keeps a Unicode grapheme cluster intact', () => {
  const familyEmoji = '👨‍👩‍👧‍👦';
  const ctx = { measureText: value => ({ width: Array.from(value).length }) };
  const lines = wrapLine(ctx, familyEmoji, 1);
  assert.equal(lines.map(line => line.text).join(''), familyEmoji);
  assert.equal(lines.length, 1);
});

test('PDF line wrapping handles long unbroken words without dropping content', () => {
  const ctx = { measureText: value => ({ width: Array.from(value).length }) };
  const lines = wrapLine(ctx, 'abcdefgh', 3);
  assert.equal(lines.map(line => line.text).join(''), 'abcdefgh');
  assert.ok(lines.every(line => line.text.length <= 3));
});
