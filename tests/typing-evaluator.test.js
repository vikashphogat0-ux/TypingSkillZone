import test from 'node:test';
import assert from 'node:assert/strict';
import { countWordErrors, evaluateTyping } from '../src/typing-evaluator.js';

test('whole-word evaluation counts a single character typo as one word error', () => {
  assert.equal(countWordErrors('typing skill zone', 'typong skill zone'), 1);
});

test('whole-word evaluation aligns insertions and omissions rather than shifting all later words', () => {
  assert.equal(countWordErrors('one two three four five', 'one three four five'), 1);
  assert.equal(countWordErrors('one two three four five', 'one extra two three four five'), 1);
});

test('whole-word evaluation handles an empty passage and empty input', () => {
  assert.equal(countWordErrors('', ''), 0);
  assert.equal(countWordErrors('one two', ''), 2);
  assert.equal(countWordErrors('', 'one two'), 2);
});

test('per-error penalty is applied directly and is not divided by test duration', () => {
  const expectedText = 'a'.repeat(500);
  const typedText = 'b' + 'a'.repeat(499);
  const result = evaluateTyping({
    expectedText,
    typedText,
    elapsedSeconds: 600,
    evaluationMode: 'character',
    errorPenalty: 1
  });

  assert.equal(result.grossWPM, 10);
  assert.equal(result.errorCount, 1);
  assert.equal(result.netWPM, 9);
});

test('zero per-error penalty is preserved', () => {
  const result = evaluateTyping({
    expectedText: 'a'.repeat(500),
    typedText: 'b' + 'a'.repeat(499),
    elapsedSeconds: 600,
    errorPenalty: 0
  });

  assert.equal(result.errorCount, 1);
  assert.equal(result.netWPM, 10);
});

test('whole-word mode qualifies from whole-word error count and configured thresholds', () => {
  const result = evaluateTyping({
    expectedText: 'alpha beta gamma delta',
    typedText: 'alpha betx gamma delta',
    elapsedSeconds: 60,
    evaluationMode: 'word',
    errorPenalty: 1,
    maxErrors: 1,
    requiredNetWPM: 1,
    minAccuracy: 80
  });

  assert.equal(result.errorCount, 1);
  assert.equal(result.qualified, true);
  assert.equal(result.requirements.errors.met, true);
});

test('Hindi graphemes are counted as grapheme clusters, not UTF-16 code units', () => {
  const result = evaluateTyping({
    expectedText: 'कर्म',
    typedText: 'कर्म',
    elapsedSeconds: 60,
    evaluationMode: 'character'
  });

  assert.equal(result.accuracy, 100);
  assert.equal(result.errorCount, 0);
});

test('maximum errors and minimum accuracy are enforced independently', () => {
  const result = evaluateTyping({
    expectedText: 'abcdefghij',
    typedText: 'abcdefghiX',
    elapsedSeconds: 60,
    evaluationMode: 'character',
    maxErrors: 0,
    minAccuracy: 95,
    requiredNetWPM: 0
  });

  assert.equal(result.requirements.accuracy.met, false);
  assert.equal(result.requirements.errors.met, false);
  assert.equal(result.qualified, false);
});
