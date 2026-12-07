import test from 'node:test';
import assert from 'node:assert/strict';
import { formatPassageText, splitSourceParagraphs } from '../src/components/passage-formatting.js';

const source = 'First examination paragraph contains enough words for meaningful typing practice.\n\nSecond paragraph explains a separate point with more than enough words.';

test('normal English format uses single Enter boundaries and no added first-line indentation', () => {
  const text = formatPassageText(source, 'normal');
  assert.equal(text.split('\n').length, 2);
  assert.doesNotMatch(text, /\n\n/u);
  assert.doesNotMatch(text, /^\s/u);
});

test('continuous format collapses all paragraph and tab boundaries into one text block', () => {
  const text = formatPassageText(source + '\n\tA final line.', 'continuous');
  assert.doesNotMatch(text, /[\t\n]/u);
  assert.equal(text, 'First examination paragraph contains enough words for meaningful typing practice. Second paragraph explains a separate point with more than enough words. A final line.');
});

test('para format supports both single and double Enter separation', () => {
  const single = formatPassageText(source, 'paragraph', { paragraphSeparator: 'single' });
  const double = formatPassageText(source, 'paragraph', { paragraphSeparator: 'double' });
  assert.equal(single.split('\n').length, 2);
  assert.equal(double.split('\n\n').length, 2);
});

test('tab and para format prefixes every paragraph with a literal tab', () => {
  const text = formatPassageText(source, 'tabbed');
  assert.match(text, /^\t/u);
  assert.match(text, /\n\n\t/u);
  assert.equal((text.match(/^\t/gm) || []).length, 2);
});

test('paragraph extraction accepts source documents with one Enter between paragraphs', () => {
  assert.deepEqual(
    splitSourceParagraphs('First paragraph with enough words.\nSecond paragraph with different content.'),
    ['First paragraph with enough words.', 'Second paragraph with different content.']
  );
});
