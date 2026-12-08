import test from 'node:test';
import assert from 'node:assert/strict';
import {
  analyzeTyping,
  countCharacterErrors,
  countKeystrokes,
  evaluateTyping
} from '../src/typing-evaluator.js';

const mistakeSummary = (expected, typed) => {
  const { summary } = analyzeTyping(expected, typed);
  return { full: summary.fullMistakes, half: summary.halfMistakes, total: summary.totalMistakes };
};

test('validation matrix: exact input has no mistakes', () => {
  assert.deepEqual(mistakeSummary('The quick brown fox.', 'The quick brown fox.'), { full: 0, half: 0, total: 0 });
});

test('validation matrix: invisible formatting characters are ignored', () => {
  assert.deepEqual(mistakeSummary('typing skill zone', 'typing\u200B skill zone'), { full: 0, half: 0, total: 0 });
  assert.equal(countCharacterErrors('typing', 'typ\u200Bing'), 0);
});

test('validation matrix: clearly wrong replacement word is one full mistake', () => {
  assert.deepEqual(mistakeSummary('the fox jumps', 'the wolf jumps'), { full: 1, half: 0, total: 1 });
});

test('validation matrix: one omitted reference word is one full mistake', () => {
  assert.deepEqual(mistakeSummary('alpha beta gamma delta', 'alpha gamma delta'), { full: 1, half: 0, total: 1 });
});

test('validation matrix: one inserted word is one full mistake', () => {
  assert.deepEqual(mistakeSummary('alpha beta gamma', 'alpha extra beta gamma'), { full: 1, half: 0, total: 1 });
});

test('validation matrix: a near-miss spelling error is one half mistake', () => {
  assert.deepEqual(mistakeSummary('the quick brown fox', 'the quik brown fox'), { full: 0, half: 1, total: 0.5 });
});

test('validation matrix: capitalization and punctuation are diagnosed as half mistakes', () => {
  assert.deepEqual(mistakeSummary('Hello, world!', 'hello world!'), { full: 0, half: 1, total: 0.5 });
  assert.deepEqual(mistakeSummary('Hello, world!', 'Hello world'), { full: 0, half: 1, total: 0.5 });
});

test('validation matrix: split and merged word boundaries are half mistakes', () => {
  assert.deepEqual(mistakeSummary('cannot continue', 'can not continue'), { full: 0, half: 1, total: 0.5 });
  assert.deepEqual(mistakeSummary('can not continue', 'cannot continue'), { full: 0, half: 1, total: 0.5 });
});

test('validation matrix: adjacent transposition is one half mistake', () => {
  assert.deepEqual(mistakeSummary('red blue green', 'blue red green'), { full: 0, half: 1, total: 0.5 });
});

test('validation matrix: untouched trailing reference text is not counted as omission', () => {
  assert.deepEqual(mistakeSummary('alpha beta gamma delta', 'alpha beta'), { full: 0, half: 0, total: 0 });
});

test('validation matrix: Hindi keystrokes count grapheme clusters', () => {
  const expectedCount = Array.from(new Intl.Segmenter('hi', { granularity: 'grapheme' }).segment('कर्मचारी')).length;
  assert.equal(countKeystrokes('कर्मचारी'), expectedCount);
  assert.equal(countCharacterErrors('कर्मचारी व्यवस्था', 'कर्मचारी व्यवस्था'), 0);
});

test('validation matrix: configured generic WPM penalty and qualification gates are deterministic', () => {
  const result = evaluateTyping({
    expectedText: 'a'.repeat(500), typedText: 'b' + 'a'.repeat(499), elapsedSeconds: 600,
    evaluationMode: 'character', errorPenalty: 1, maxErrors: 1, requiredNetWPM: 9, minAccuracy: 99
  });
  assert.equal(result.grossWPM, 10);
  assert.equal(result.errorCount, 1);
  assert.equal(result.netWPM, 9);
  assert.equal(result.accuracy, 99.8);
  assert.equal(result.requirements.errors.met, true);
  assert.equal(result.requirements.netWPM.met, true);
  assert.equal(result.requirements.accuracy.met, true);
  assert.equal(result.qualified, true);
});

test('validation matrix: exceeding a configured qualification gate fails qualification', () => {
  const result = evaluateTyping({
    expectedText: 'a'.repeat(500), typedText: 'b' + 'a'.repeat(499), elapsedSeconds: 600,
    evaluationMode: 'character', errorPenalty: 1, maxErrors: 0, requiredNetWPM: 9, minAccuracy: 99
  });
  assert.equal(result.requirements.errors.met, false);
  assert.equal(result.qualified, false);
});
