import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { analyzeTyping } from '../src/typing-evaluator.js';

function loadRenderHighlightedPassage() {
  const src = fs.readFileSync(new URL('../frontend/app/test.js', import.meta.url), 'utf8');
  const start = src.indexOf('function renderHighlightedPassage(');
  const end = src.indexOf('export function renderResultPage(', start);
  assert.ok(start !== -1 && end !== -1, 'renderHighlightedPassage not found in frontend/app/test.js');
  const fnSource = src.slice(start, end);
  const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  return new Function('esc', `${fnSource}\nreturn renderHighlightedPassage;`)(esc);
}

function toHighlightRows(rows) {
  return rows.map((row) => ({
    ...row,
    referenceStartIndex: row.expectedIndex >= 0 ? row.expectedIndex : -1,
    referenceWordCount: row.expectedIndex >= 0 ? Math.max(1, (row.expectedIndexEnd ?? row.expectedIndex) - row.expectedIndex + 1) : 1,
    typedStartIndex: row.typedIndex >= 0 ? row.typedIndex : -1,
    typedWordCount: row.typedIndex >= 0 ? Math.max(1, (row.typedIndexEnd ?? row.typedIndex) - row.typedIndex + 1) : 1
  }));
}

function assertNoNaNMetrics(analysis) {
  for (const [k, v] of Object.entries(analysis.summary)) {
    if (typeof v === 'number') assert.ok(Number.isFinite(v), `summary.${k} must be finite, got ${v}`);
  }
  for (const [k, v] of Object.entries(analysis.wordStats)) {
    if (typeof v === 'number') assert.ok(Number.isFinite(v), `wordStats.${k} must be finite, got ${v}`);
  }
}

test('wrong word detection, exact counts, and highlighting classes', () => {
  const ref = 'alpha beta gamma delta';
  const typed = 'alpha zebra gamma delta';
  const analysis = analyzeTyping(ref, typed);
  assertNoNaNMetrics(analysis);
  assert.equal(analysis.wordStats.substitutions, 1);
  assert.equal(analysis.wordStats.exactWords, 3);
  assert.equal(analysis.summary.fullMistakes, 1);
  assert.equal(analysis.summary.halfMistakes, 0);
  assert.equal(analysis.summary.wordErrorCount, 1);
  const wrongRow = analysis.rows.find((r) => r.expected === 'beta');
  assert.equal(wrongRow.status, 'wrong');
  assert.equal(wrongRow.errorType, 'wrong-word');

  const render = loadRenderHighlightedPassage();
  const mapped = toHighlightRows(analysis.rows);
  const refHtml = render(ref, mapped, 'reference', 0);
  const typedHtml = render(typed, mapped, 'typed', 0);
  assert.match(refHtml, /class="word-token word-wrong"[^>]*>beta</);
  assert.match(typedHtml, /class="word-token word-wrong"[^>]*>zebra</);
});

test('omitted word detection, exact counts, and highlighting classes', () => {
  const ref = 'one two three four';
  const typed = 'one three four';
  const analysis = analyzeTyping(ref, typed);
  assertNoNaNMetrics(analysis);
  assert.equal(analysis.wordStats.omissions, 1);
  assert.equal(analysis.wordStats.exactWords, 3);
  assert.equal(analysis.summary.fullMistakes, 1);
  assert.equal(analysis.summary.wordErrorCount, 1);
  const missingRow = analysis.rows.find((r) => r.expected === 'two');
  assert.equal(missingRow.status, 'missing');

  const render = loadRenderHighlightedPassage();
  const mapped = toHighlightRows(analysis.rows);
  const refHtml = render(ref, mapped, 'reference', 0);
  const typedHtml = render(typed, mapped, 'typed', 0);
  assert.match(refHtml, /class="word-token word-missing"[^>]*>two</);
  assert.match(typedHtml, /class="word-placeholder word-missing"[^>]*>\[omitted\]</);
});

test('extra word detection, exact counts, and highlighting classes', () => {
  const ref = 'one two three';
  const typed = 'one extra two three';
  const analysis = analyzeTyping(ref, typed);
  assertNoNaNMetrics(analysis);
  assert.equal(analysis.wordStats.extraWords, 1);
  assert.equal(analysis.wordStats.exactWords, 3);
  assert.equal(analysis.summary.fullMistakes, 1);
  assert.equal(analysis.summary.wordErrorCount, 1);
  const extraRow = analysis.rows.find((r) => r.typed === 'extra');
  assert.equal(extraRow.status, 'extra');

  const render = loadRenderHighlightedPassage();
  const mapped = toHighlightRows(analysis.rows);
  const refHtml = render(ref, mapped, 'reference', 0);
  const typedHtml = render(typed, mapped, 'typed', 0);
  assert.match(refHtml, /class="word-placeholder word-extra"[^>]*>\[extra\]</);
  assert.match(typedHtml, /class="word-token word-extra"[^>]*>extra</);
});

test('punctuation error detection, exact counts, and highlighting classes', () => {
  const ref = 'Hello, world.';
  const typed = 'Hello world!';
  const analysis = analyzeTyping(ref, typed);
  assertNoNaNMetrics(analysis);
  assert.equal(analysis.wordStats.punctuationErrors, 2);
  assert.equal(analysis.wordStats.exactWords, 0);
  assert.equal(analysis.summary.fullMistakes, 0);
  assert.equal(analysis.summary.halfMistakes, 2);
  assert.equal(analysis.summary.totalMistakes, 1);
  assert.equal(analysis.summary.wordErrorCount, 2);
  assert.equal(analysis.rows[0].status, 'partial');
  assert.equal(analysis.rows[0].errorType, 'punctuation');
  assert.equal(analysis.rows[1].status, 'partial');
  assert.equal(analysis.rows[1].errorType, 'punctuation');

  const render = loadRenderHighlightedPassage();
  const mapped = toHighlightRows(analysis.rows);
  assert.match(render(ref, mapped, 'reference', 0), /class="word-token word-partial"[^>]*>Hello,</);
  assert.match(render(typed, mapped, 'typed', 0), /class="word-token word-partial"[^>]*>world!</);
});

test('case error detection, exact counts, and highlighting classes', () => {
  const ref = 'India wins today';
  const typed = 'india Wins today';
  const analysis = analyzeTyping(ref, typed);
  assertNoNaNMetrics(analysis);
  assert.equal(analysis.wordStats.capitalizationErrors, 2);
  assert.equal(analysis.wordStats.exactWords, 1);
  assert.equal(analysis.summary.fullMistakes, 0);
  assert.equal(analysis.summary.halfMistakes, 2);
  assert.equal(analysis.summary.totalMistakes, 1);
  assert.equal(analysis.summary.wordErrorCount, 2);
  assert.equal(analysis.rows[0].status, 'partial');
  assert.equal(analysis.rows[0].errorType, 'capitalization');
  assert.equal(analysis.rows[1].status, 'partial');
  assert.equal(analysis.rows[1].errorType, 'capitalization');

  const render = loadRenderHighlightedPassage();
  const mapped = toHighlightRows(analysis.rows);
  assert.match(render(ref, mapped, 'reference', 0), /class="word-token word-partial"[^>]*>India</);
  assert.match(render(typed, mapped, 'typed', 0), /class="word-token word-partial"[^>]*>Wins</);
});

test('combined error matrix avoids double-counting and misaligned classes', () => {
  const ref = 'The quick, brown fox jumps over';
  const typed = 'the quick zebra extra jumps over';
  const analysis = analyzeTyping(ref, typed);
  assertNoNaNMetrics(analysis);
  assert.equal(analysis.wordStats.referenceWords, 6);
  assert.equal(analysis.wordStats.typedWords, 6);
  assert.equal(analysis.wordStats.capitalizationErrors, 1);
  assert.equal(analysis.wordStats.punctuationErrors, 1);
  assert.equal(analysis.summary.wordErrorCount, analysis.rows.filter((r) => r.status !== 'correct').length);
  const render = loadRenderHighlightedPassage();
  const mapped = toHighlightRows(analysis.rows);
  const refHtml = render(ref, mapped, 'reference', 0);
  assert.match(refHtml, /word-partial/);
  assert.match(refHtml, /word-correct/);
});

test('renderHighlightedPassage bug check: raw analyzeTyping rows use expectedIndex/typedIndex', () => {
  const ref = 'alpha beta gamma';
  const typed = 'alpha zebra gamma';
  const analysis = analyzeTyping(ref, typed);
  const render = loadRenderHighlightedPassage();
  const refHtml = render(ref, analysis.rows, 'reference', 0);
  const typedHtml = render(typed, analysis.rows, 'typed', 0);
  // Raw rows lack referenceStartIndex/typedStartIndex, so highlighting must still work once fixed.
  assert.match(refHtml, /class="word-token word-wrong"[^>]*>beta</);
  assert.match(typedHtml, /class="word-token word-wrong"[^>]*>zebra</);
});
