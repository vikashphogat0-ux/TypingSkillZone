import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeTyping, evaluateTyping, countKeystrokes } from '../src/typing-evaluator.js';

test('validation matrix: case and punctuation are classified as half mistakes, not spelling substitutions', () => {
  const result = analyzeTyping('Hello, world!', 'hello world');

  assert.equal(result.summary.fullMistakes, 0);
  assert.equal(result.summary.halfMistakes, 2);
  assert.equal(result.wordStats.capitalizationErrors, 1);
  assert.equal(result.wordStats.punctuationErrors, 2);
  assert.equal(result.summary.wordErrorCount, 2);
});

test('validation matrix: a spacing-only boundary defect is counted once', () => {
  const result = analyzeTyping('one two three', 'one  two three');

  assert.equal(result.wordStats.spacingErrors, 1);
  assert.equal(result.summary.wordErrorCount, 1);
  assert.equal(result.summary.fullMistakes, 0);
  assert.equal(result.summary.halfMistakes, 1);
});

test('validation matrix: spelling near-miss, wrong word and extra word remain distinct', () => {
  const result = analyzeTyping(
    'the quick brown fox jumps',
    'the quik brown fast jumps extra'
  );

  assert.deepEqual(result.rows.map(row => row.status), [
    'correct', 'partial', 'correct', 'wrong', 'correct', 'extra'
  ]);
  assert.equal(result.summary.halfMistakes, 1);
  assert.equal(result.summary.fullMistakes, 2);
  assert.equal(result.wordStats.spellingErrors, 1);
  assert.equal(result.wordStats.substitutions, 1);
  assert.equal(result.wordStats.extraWords, 1);
});

test('validation matrix: unattempted trailing reference words are not treated as omissions', () => {
  const result = analyzeTyping('one two three four', 'one two');

  assert.equal(result.summary.fullMistakes, 0);
  assert.equal(result.summary.halfMistakes, 0);
  assert.equal(result.summary.wordErrorCount, 0);
  assert.equal(result.wordStats.unattemptedWords, 2);
});

test('validation matrix: gross WPM and generic per-error net WPM formula are deterministic', () => {
  const expectedText = 'a'.repeat(500);
  const typedText = 'b' + 'a'.repeat(499);
  const result = evaluateTyping({
    expectedText,
    typedText,
    elapsedSeconds: 600,
    evaluationMode: 'character',
    errorPenalty: 1
  });

  assert.equal(result.typedLength, 500);
  assert.equal(result.grossWPM, 10);
  assert.equal(result.errorCount, 1);
  assert.equal(result.netWPM, 9);
  assert.equal(result.accuracy, 99.8);
});

test('validation matrix: qualification passes when every configured threshold is met exactly', () => {
  const result = evaluateTyping({
    expectedText: 'a'.repeat(500),
    typedText: 'a'.repeat(500),
    elapsedSeconds: 600,
    evaluationMode: 'character',
    errorPenalty: 1,
    maxErrors: 0,
    requiredNetWPM: 10,
    minAccuracy: 100
  });

  assert.equal(result.grossWPM, 10);
  assert.equal(result.netWPM, 10);
  assert.equal(result.accuracy, 100);
  assert.equal(result.qualified, true);
  assert.equal(result.requirements.netWPM.met, true);
  assert.equal(result.requirements.accuracy.met, true);
  assert.equal(result.requirements.errors.met, true);
});

test('validation matrix: qualification fails independently when any one threshold is missed', () => {
  const base = {
    expectedText: 'a'.repeat(500),
    typedText: 'a'.repeat(500),
    elapsedSeconds: 600,
    evaluationMode: 'character',
    errorPenalty: 0,
    maxErrors: 0,
    requiredNetWPM: 10,
    minAccuracy: 100
  };

  const missesSpeed = evaluateTyping({ ...base, requiredNetWPM: 10.01 });
  const missesAccuracy = evaluateTyping({ ...base, minAccuracy: 100.1 });
  const missesErrors = evaluateTyping({
    ...base,
    typedText: 'b' + 'a'.repeat(499),
    maxErrors: 0
  });

  assert.equal(missesSpeed.requirements.netWPM.met, false);
  assert.equal(missesSpeed.qualified, false);
  assert.equal(missesAccuracy.requirements.accuracy.met, false);
  assert.equal(missesAccuracy.qualified, false);
  assert.equal(missesErrors.requirements.errors.met, false);
  assert.equal(missesErrors.qualified, false);
});

test('validation matrix: Hindi stroke counts use Unicode code points, not grapheme clusters', () => {
  assert.equal(countKeystrokes('कर्म'), 4);
  assert.equal(countKeystrokes('किताब'), 5);
  assert.equal(countKeystrokes('क़'), 2);
  assert.equal(countKeystrokes('क़'), 2);
  assert.equal(analyzeTyping('क़', 'क़').characterStats.correctStrokes, 2);
  const hindiAnalysis = analyzeTyping('कर्म', 'कर्म');
  assert.equal(hindiAnalysis.characterStats.correctCharacters, 2);
  assert.equal(hindiAnalysis.characterStats.correctStrokes, 4);
  const result = evaluateTyping({
    expectedText: 'कर्मचारी व्यवस्था',
    typedText: 'कर्मचारी व्यवस्था',
    elapsedSeconds: 60,
    evaluationMode: 'character'
  });

  assert.equal(result.accuracy, 100);
  assert.equal(result.errorCount, 0);
});
