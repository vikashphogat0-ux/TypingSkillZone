import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeTyping, countWordErrors, countCharacterErrors, countKeystrokes, createLiveWordAligner, evaluateTyping } from '../src/typing-evaluator.js';


test('character accuracy uses aligned edits and does not collapse after an omitted word', () => {
  const result = evaluateTyping({
    expectedText: 'alpha beta gamma delta',
    typedText: 'alpha gamma delta',
    elapsedSeconds: 60,
    evaluationMode: 'character',
    errorPenalty: 1
  });
  assert.ok(result.accuracy > 70, 'accuracy should reflect one omission rather than positional cascade');
  assert.equal(result.characterErrors, countCharacterErrors('alpha beta gamma delta', 'alpha gamma delta'));
  assert.equal(result.unattemptedReferenceLength, 0);
});

test('a short exact attempt keeps 100 percent accuracy and excludes the unattempted passage tail', () => {
  const expected = 'The river has a healthy natural floodplain. ' +
    Array.from({length: 291}, (_, index) => 'unattempted' + index).join(' ');
  const typed = 'The river has a healthy natural floodplain.';
  const result = evaluateTyping({
    expectedText: expected,
    typedText: typed,
    elapsedSeconds: 600,
    evaluationMode: 'character',
    errorPenalty: 1
  });
  assert.equal(result.accuracy, 100);
  assert.equal(result.characterErrors, 0);
  assert.ok(result.unattemptedReferenceLength > 0);
  assert.equal(result.netWPM, result.grossWPM);
});

test('visually identical words with invisible formatting characters are exact matches', () => {
  const analysis = analyzeTyping('breathe', 'breathe\u200B');
  assert.equal(analysis.wordStats.exactWords, 1);
  assert.equal(analysis.wordStats.spellingErrors, 0);
  assert.equal(analysis.summary.wordErrorCount, 0);
  assert.equal(analysis.rows[0].status, 'correct');
  assert.equal(countCharacterErrors('breathe', 'breathe\u200B'), 0);
});

test('canonically equivalent Unicode characters do not create spelling or character errors', () => {
  assert.equal(countCharacterErrors('café', 'cafe\u0301'), 0);
  const analysis = analyzeTyping('café', 'cafe\u0301');
  assert.equal(analysis.wordStats.exactWords, 1);
  assert.equal(analysis.summary.wordErrorCount, 0);
});

test('word-level mistake count includes a spacing-only error exactly once', () => {
  const analysis = analyzeTyping('one two three', 'one  two three');
  assert.equal(analysis.wordStats.spacingErrors, 1);
  assert.equal(analysis.summary.wordErrorCount, 1);
});

test('whole-word evaluation counts a single character typo as one word error', () => {
  assert.equal(countWordErrors('typing skill zone', 'typong skill zone'), 1);
});

test('whole-word evaluation aligns insertions and omissions rather than shifting all later words', () => {
  assert.equal(countWordErrors('one two three four five', 'one three four five'), 1);
  assert.equal(countWordErrors('one two three four five', 'one extra two three four five'), 1);
});

test('whole-word evaluation handles an empty passage and empty input', () => {
  assert.equal(countWordErrors('', ''), 0);
  assert.equal(countWordErrors('one two', ''), 0); // unattempted passage is not an omission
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

test('exam keystroke counts use Unicode code points rather than visual grapheme clusters', () => {
  assert.equal(countKeystrokes('कर्म'), 4);
  assert.equal(countKeystrokes('कर्म'), Array.from('कर्म').length);
  assert.ok(countKeystrokes('कर्म') > Array.from(new Intl.Segmenter('hi', { granularity: 'grapheme' }).segment('कर्म')).length);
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


test('hybrid analysis aligns substitutions, omissions and inserted words without shifting later words', () => {
  const analysis = analyzeTyping(
    'the quick brown fox jumps',
    'the quik brown fast jumps extra'
  );
  assert.equal(analysis.wordStats.exactWords, 3);
  assert.equal(analysis.wordStats.spellingErrors, 1);
  assert.equal(analysis.wordStats.substitutions, 1);
  assert.equal(analysis.wordStats.extraWords, 1);
  assert.equal(analysis.wordStats.omissions, 0);
  assert.equal(analysis.summary.fullMistakes, 2);
  assert.equal(analysis.summary.halfMistakes, 1);
  assert.deepEqual(analysis.rows.map(row => row.status), [
    'correct', 'partial', 'correct', 'wrong', 'correct', 'extra'
  ]);
});

test('hybrid analysis separates capitalization and punctuation differences from spelling errors', () => {
  const analysis = analyzeTyping('Hello, world!', 'hello world');
  assert.equal(analysis.wordStats.capitalizationErrors, 1);
  assert.equal(analysis.wordStats.punctuationErrors, 2);
  assert.equal(analysis.summary.halfMistakes, 2);
  assert.equal(analysis.summary.fullMistakes, 0);
  assert.equal(analysis.wordStats.substitutions, 0);
});

test('hybrid analysis detects missing and repeated spaces, paragraph breaks and tabs', () => {
  const spaces = analyzeTyping('one two three', 'one  two three');
  assert.equal(spaces.wordStats.spacingErrors, 1);
  assert.equal(spaces.wordStats.paragraphBreakErrors, 0);

  const paragraph = analyzeTyping('one\ntwo', 'one two');
  assert.equal(paragraph.wordStats.spacingErrors, 1);
  assert.equal(paragraph.wordStats.paragraphBreakErrors, 1);

  const tabs = analyzeTyping('one\ttwo', 'one two');
  assert.equal(tabs.wordStats.tabErrors, 1);
});

test('hybrid analysis works with Hindi grapheme clusters and reports character differences', () => {
  const analysis = analyzeTyping('कर्मचारी व्यवस्था', 'कर्मचारी व्यावस्था');
  assert.equal(analysis.wordStats.exactWords, 1);
  assert.equal(analysis.wordStats.spellingErrors, 1);
  assert.equal(analysis.summary.halfMistakes, 1);
  assert.ok(analysis.characterStats.correctCharacters > 0);
  assert.ok(analysis.characterStats.substitutions + analysis.characterStats.missingCharacters + analysis.characterStats.extraCharacters > 0);
});

test('hybrid diagnostics do not alter the configured exam scoring formula', () => {
  const expectedText = 'alpha beta gamma';
  const typedText = 'alpha betx gamma';
  const score = evaluateTyping({
    expectedText,
    typedText,
    elapsedSeconds: 60,
    evaluationMode: 'word',
    errorPenalty: 2
  });
  const analysis = analyzeTyping(expectedText, typedText);
  assert.equal(score.errorCount, 1);
  assert.equal(score.netWPM, 1.2);
  assert.equal(analysis.summary.fullMistakes, 0);
  assert.equal(analysis.summary.halfMistakes, 1);
});

test('character scoring uses aligned edit count without shifting later characters', () => {
  const expectedText = 'the quick brown fox';
  const typedText = 'the quik brown fox';
  const alignedErrors = countCharacterErrors(expectedText, typedText);
  assert.equal(alignedErrors, 1);

  const expectedLength = Array.from(expectedText).length;
  const result = evaluateTyping({
    expectedText,
    typedText,
    elapsedSeconds: 60,
    evaluationMode: 'character'
  });
  assert.equal(result.errorCount, alignedErrors);
  assert.equal(result.characterErrors, alignedErrors);
  assert.equal(result.accuracy, Number(((expectedLength - alignedErrors) / expectedLength * 100).toFixed(1)));
});

test('live word mapping starts at the first reference word even when that word repeats later', () => {
  const aligner = createLiveWordAligner('in this way the city grows in many ways');
  aligner.append('in');
  assert.equal(aligner.getLastMatchedExpectedIndex(), 0);
  assert.equal(aligner.getCurrentExpectedIndex(), 1);
  assert.equal(aligner.getWordStates()[0].expectedIndex, 0);
  assert.equal(aligner.getWordStates()[0].status, 'correct');
});

test('live word mapping marks a completed spelling error at its exact reference position', () => {
  const aligner = createLiveWordAligner('one two three four');
  aligner.append('one');
  aligner.append('unexpected');
  const states = aligner.getWordStates();
  assert.equal(states[1].expectedIndex, 1);
  assert.equal(states[1].expected, 'two');
  assert.equal(states[1].typed, 'unexpected');
  assert.equal(states[1].status, 'wrong');
  assert.equal(aligner.getCurrentExpectedIndex(), 2);
});

test('live word mapping identifies capitalization and punctuation as partial differences', () => {
  const aligner = createLiveWordAligner('Hello, world!');
  aligner.append('hello,');
  aligner.append('world');
  assert.equal(aligner.getWordStates()[0].status, 'partial');
  assert.equal(aligner.getWordStates()[1].status, 'partial');
});

test('live word mapping flags words beyond the supplied reference as extra', () => {
  const aligner = createLiveWordAligner('one two');
  aligner.append('one');
  aligner.append('two');
  aligner.append('extra');
  assert.equal(aligner.getWordStates()[2].status, 'extra');
  assert.equal(aligner.getWordStates()[2].expectedIndex, -1);
  assert.equal(aligner.getCurrentExpectedIndex(), 2);
});

test('long passage alignment maps inserted and omitted words without positional fallback', () => {
  const expected = Array.from({length: 2001}, (_, index) => 'word' + index).join(' ');
  const words = Array.from({length: 2001}, (_, index) => 'word' + index);
  words.splice(1000, 0, 'unexpected');
  words.splice(1501, 1);
  const typed = words.join(' ');
  const analysis = analyzeTyping(expected, typed);
  assert.equal(analysis.wordStats.extraWords, 1);
  assert.equal(analysis.wordStats.omissions, 1);
  assert.equal(analysis.wordStats.substitutions, 0);
  assert.equal(analysis.wordStats.exactWords, 2000);
  assert.equal(analysis.summary.fullMistakes, 2);
});


test('unfinished passage tail is recorded as not attempted, not omitted words or character errors', () => {
  const expected = 'one two three four five';
  const typed = 'one two';
  const analysis = analyzeTyping(expected, typed);

  assert.equal(analysis.wordStats.referenceWords, 5);
  assert.equal(analysis.wordStats.attemptedReferenceWords, 2);
  assert.equal(analysis.wordStats.unattemptedWords, 3);
  assert.equal(analysis.wordStats.typedWords, 2);
  assert.equal(analysis.wordStats.exactWords, 2);
  assert.equal(analysis.wordStats.omissions, 0);
  assert.equal(analysis.summary.fullMistakes, 0);
  assert.equal(analysis.attemptedReferenceEnd, 'one two'.length);

  const score = evaluateTyping({
    expectedText: expected,
    typedText: typed,
    elapsedSeconds: 60,
    evaluationMode: 'character',
    errorPenalty: 1
  });
  assert.equal(score.accuracy, 100);
  assert.equal(score.errorCount, 0);
});

test('a trailing completed-word separator matches the reference instead of becoming an extra character', () => {
  const expected = 'one two three';
  const typed = 'one two ';
  const analysis = analyzeTyping(expected, typed);
  assert.equal(analysis.wordStats.attemptedReferenceWords, 2);
  assert.equal(analysis.attemptedReferenceEnd, typed.length);
  const score = evaluateTyping({
    expectedText: expected,
    typedText: typed,
    elapsedSeconds: 60,
    evaluationMode: 'character'
  });
  assert.equal(score.accuracy, 100);
  assert.equal(score.errorCount, 0);
});

test('an omitted word inside the attempted span remains a full mistake while the later tail is unattempted', () => {
  const analysis = analyzeTyping('one two three four five', 'one three');
  assert.equal(analysis.wordStats.attemptedReferenceWords, 3);
  assert.equal(analysis.wordStats.unattemptedWords, 2);
  assert.equal(analysis.wordStats.omissions, 1);
  assert.equal(analysis.wordStats.exactWords, 2);
  assert.equal(analysis.summary.fullMistakes, 1);
  assert.deepEqual(analysis.rows.map(row => row.status), ['correct', 'missing', 'correct']);
});

test('RKC-style letter-level spelling errors count as half mistakes and wrong-word replacements as full', () => {
  const partial = analyzeTyping('typing practice', 'typong practice');
  assert.equal(partial.wordStats.spellingErrors, 1);
  assert.equal(partial.summary.halfMistakes, 1);
  assert.equal(partial.summary.fullMistakes, 0);

  const full = analyzeTyping('typing practice', 'typing exercise');
  assert.equal(full.wordStats.substitutions, 1);
  assert.equal(full.summary.fullMistakes, 1);
});

test('long-passage alignment preserves an internal omission and excludes the untouched tail', () => {
  const expectedWords = Array.from({length:2002}, (_, index) => 'word' + index);
  const typedWords = expectedWords.slice(0, 2000);
  typedWords.splice(100, 1);
  const analysis = analyzeTyping(expectedWords.join(' '), typedWords.join(' '));

  assert.equal(analysis.wordStats.referenceWords, 2002);
  assert.equal(analysis.wordStats.attemptedReferenceWords, 2000);
  assert.equal(analysis.wordStats.unattemptedWords, 2);
  assert.equal(analysis.wordStats.typedWords, 1999);
  assert.equal(analysis.wordStats.omissions, 1);
  assert.equal(analysis.wordStats.extraWords, 0);
  assert.equal(analysis.wordStats.exactWords, 1999);
  assert.equal(analysis.summary.fullMistakes, 1);
});

test('long passage maps an internal omission and leaves the remaining tail unattempted', () => {
  const expectedWords = Array.from({length: 3000}, (_, index) => 'word' + index);
  const expected = expectedWords.join(' ');
  const typedWords = expectedWords.slice(0, 1500);
  typedWords.splice(700, 1);
  const typed = typedWords.join(' ');
  const analysis = analyzeTyping(expected, typed);

  assert.equal(analysis.wordStats.typedWords, 1499);
  assert.equal(analysis.wordStats.attemptedReferenceWords, 1500);
  assert.equal(analysis.wordStats.omissions, 1);
  assert.equal(analysis.wordStats.exactWords, 1499);
  assert.equal(analysis.wordStats.unattemptedWords, 1500);
  assert.equal(analysis.summary.fullMistakes, 1);
  assert.equal(analysis.summary.wordErrorCount, 1);
});

test('joined adjacent words are one half spacing mistake, not a spelling error plus omission', () => {
  const analysis = analyzeTyping(
    'conservation can become a powerful instrument',
    'conservationcan become a powerful instrument'
  );
  assert.equal(analysis.wordStats.typedWords, 5);
  assert.equal(analysis.wordStats.attemptedReferenceWords, 6);
  assert.equal(analysis.wordStats.unattemptedWords, 0);
  assert.equal(analysis.wordStats.omissions, 0);
  assert.equal(analysis.wordStats.extraWords, 0);
  assert.equal(analysis.wordStats.substitutions, 0);
  assert.equal(analysis.wordStats.spellingErrors, 0);
  assert.equal(analysis.wordStats.spacingErrors, 1);
  assert.equal(analysis.summary.fullMistakes, 0);
  assert.equal(analysis.summary.halfMistakes, 1);
  assert.equal(analysis.rows[0].errorType, 'spacing-merge');
  assert.deepEqual(analysis.rows.map(row => row.status), ['partial','correct','correct','correct','correct']);
});

test('split reference word fragments form one half spacing mistake without shifting next words', () => {
  const analysis = analyzeTyping(
    'conservation can become',
    'conserv ation can become'
  );
  assert.equal(analysis.wordStats.omissions, 0);
  assert.equal(analysis.wordStats.extraWords, 0);
  assert.equal(analysis.wordStats.substitutions, 0);
  assert.equal(analysis.wordStats.spacingErrors, 1);
  assert.equal(analysis.summary.fullMistakes, 0);
  assert.equal(analysis.summary.halfMistakes, 1);
  assert.equal(analysis.rows[0].errorType, 'spacing-split');
  assert.equal(analysis.wordStats.exactWords, 2);
});

test('adjacent transposed words form one half mistake instead of two substitutions', () => {
  const analysis = analyzeTyping('I hope you agree', 'hope I you agree');
  assert.equal(analysis.wordStats.transpositionErrors, 1);
  assert.equal(analysis.wordStats.substitutions, 0);
  assert.equal(analysis.wordStats.omissions, 0);
  assert.equal(analysis.wordStats.extraWords, 0);
  assert.equal(analysis.summary.fullMistakes, 0);
  assert.equal(analysis.summary.halfMistakes, 1);
  assert.equal(analysis.rows[0].errorType, 'transposition');
});

test('an incomplete final word is full mistake and the untyped tail remains not attempted', () => {
  const analysis = analyzeTyping('conservation can become', 'conserv');
  assert.equal(analysis.wordStats.substitutions, 1);
  assert.equal(analysis.wordStats.omissions, 0);
  assert.equal(analysis.wordStats.unattemptedWords, 2);
  assert.equal(analysis.summary.fullMistakes, 1);
  assert.equal(analysis.rows[0].errorType, 'incomplete-word');
  assert.equal(analysis.rows[0].status, 'wrong');
});

test('live joined word advances reference cursor by two words', () => {
  const aligner = createLiveWordAligner('conservation can become');
  const state = aligner.append('conservationcan');
  assert.equal(state.errorType, 'spacing-merge');
  assert.equal(state.expectedIndex, 0);
  assert.equal(state.expectedIndexEnd, 1);
  assert.equal(aligner.getCurrentExpectedIndex(), 2);
  aligner.append('become');
  assert.equal(aligner.getWordStates()[1].expected, 'become');
  assert.equal(aligner.getWordStates()[1].status, 'correct');
  assert.equal(aligner.getCurrentExpectedIndex(), 3);
});

test('live split fragments keep the current reference cursor on the following word', () => {
  const aligner = createLiveWordAligner('conservation can');
  aligner.append('conserv');
  assert.equal(aligner.getCurrentExpectedIndex(), 1);
  const split = aligner.append('ation');
  assert.equal(split.errorType, 'spacing-split');
  assert.equal(aligner.getCurrentExpectedIndex(), 1);
  aligner.append('can');
  assert.equal(aligner.getCurrentExpectedIndex(), 2);
  assert.equal(aligner.getWordStates()[1].status, 'correct');
});

test('live word transposition consumes both reference positions once', () => {
  const aligner = createLiveWordAligner('I hope you');
  aligner.append('hope');
  aligner.append('I');
  assert.equal(aligner.getWordStates().length, 1);
  assert.equal(aligner.getWordStates()[0].errorType, 'transposition');
  assert.equal(aligner.getCurrentExpectedIndex(), 2);
  aligner.append('you');
  assert.equal(aligner.getWordStates()[1].status, 'correct');
});

test('spacing diagnostics are attached to the exact mapped word boundary', () => {
  const analysis = analyzeTyping('one\ntwo three', 'one two  three');
  const detail = analysis.rows.find(row => row.spacingError);
  assert.ok(detail);
  assert.equal(detail.spacingError.expected, '\n');
  assert.equal(detail.spacingError.typed, ' ');
  assert.equal(detail.spacingError.paragraphBreak, true);
});

test('large linear-space alignment keeps a final joined word pair inside the attempted span', () => {
  const expectedWords = Array.from({ length: 2000 }, (_, index) => 'word' + index);
  const typedWords = expectedWords.slice(0, -2);
  typedWords.push(expectedWords.at(-2) + expectedWords.at(-1));
  const analysis = analyzeTyping(expectedWords.join(' '), typedWords.join(' '));
  console.log('HIRSCHBERG_TRANSPOSE_DEBUG', JSON.stringify({stats: analysis.wordStats, rows: analysis.rows.slice(994, 1006)}));

  assert.equal(analysis.wordStats.attemptedReferenceWords, 2000);
  assert.equal(analysis.wordStats.unattemptedWords, 0);
  assert.equal(analysis.wordStats.omissions, 0);
  assert.equal(analysis.wordStats.extraWords, 0);
  assert.equal(analysis.wordStats.substitutions, 0);
  assert.equal(analysis.wordStats.spacingErrors, 1);
  assert.equal(analysis.summary.fullMistakes, 0);
  assert.equal(analysis.summary.halfMistakes, 1);
  assert.equal(analysis.summary.wordErrorCount, 1);
  assert.equal(analysis.rows.at(-1).errorType, 'spacing-merge');
});

test('large linear-space alignment retains a final split word as one spacing mistake', () => {
  const expectedWords = Array.from({ length: 2000 }, (_, index) => 'word' + index);
  const finalWord = expectedWords.pop();
  const typedWords = [...expectedWords, finalWord.slice(0, 4), finalWord.slice(4)];
  const analysis = analyzeTyping([...expectedWords, finalWord].join(' '), typedWords.join(' '));

  assert.equal(analysis.wordStats.attemptedReferenceWords, 2000);
  assert.equal(analysis.wordStats.unattemptedWords, 0);
  assert.equal(analysis.wordStats.omissions, 0);
  assert.equal(analysis.wordStats.extraWords, 0);
  assert.equal(analysis.wordStats.spacingErrors, 1);
  assert.equal(analysis.summary.fullMistakes, 0);
  assert.equal(analysis.summary.halfMistakes, 1);
  assert.equal(analysis.rows.at(-1).errorType, 'spacing-split');
});

test('large linear-space alignment classifies a final transposed pair once', () => {
  const expectedWords = Array.from({ length: 2000 }, (_, index) => 'word' + index);
  const typedWords = [...expectedWords];
  [typedWords[typedWords.length - 2], typedWords[typedWords.length - 1]] =
    [typedWords[typedWords.length - 1], typedWords[typedWords.length - 2]];
  const analysis = analyzeTyping(expectedWords.join(' '), typedWords.join(' '));

  assert.equal(analysis.wordStats.attemptedReferenceWords, 2000);
  assert.equal(analysis.wordStats.unattemptedWords, 0);
  assert.equal(analysis.wordStats.omissions, 0);
  assert.equal(analysis.wordStats.extraWords, 0);
  assert.equal(analysis.wordStats.substitutions, 0);
  assert.equal(analysis.wordStats.transpositionErrors, 1);
  assert.equal(analysis.summary.fullMistakes, 0);
  assert.equal(analysis.summary.halfMistakes, 1);
  assert.equal(analysis.rows.at(-1).errorType, 'transposition');
});


test('large linear-space alignment preserves a merged pair across the Hirschberg midpoint', () => {
  const expectedWords = Array.from({ length: 2000 }, (_, index) => 'word' + index);
  const typedWords = expectedWords.slice();
  typedWords.splice(999, 2, expectedWords[999] + expectedWords[1000]);
  const analysis = analyzeTyping(expectedWords.join(' '), typedWords.join(' '));

  assert.equal(analysis.wordStats.attemptedReferenceWords, 2000);
  assert.equal(analysis.wordStats.unattemptedWords, 0);
  assert.equal(analysis.wordStats.omissions, 0);
  assert.equal(analysis.wordStats.extraWords, 0);
  assert.equal(analysis.wordStats.substitutions, 0);
  assert.equal(analysis.wordStats.spacingErrors, 1);
  assert.equal(analysis.summary.fullMistakes, 0);
  assert.equal(analysis.summary.halfMistakes, 1);
  assert.equal(analysis.rows.filter(row => row.errorType === 'spacing-merge').length, 1);
});

test('large linear-space alignment preserves a split word across the Hirschberg midpoint', () => {
  const expectedWords = Array.from({ length: 2000 }, (_, index) => 'word' + index);
  const typedWords = expectedWords.slice();
  const splitWord = typedWords.splice(999, 1)[0];
  typedWords.splice(999, 0, splitWord.slice(0, 4), splitWord.slice(4));
  const analysis = analyzeTyping(expectedWords.join(' '), typedWords.join(' '));

  assert.equal(analysis.wordStats.attemptedReferenceWords, 2000);
  assert.equal(analysis.wordStats.unattemptedWords, 0);
  assert.equal(analysis.wordStats.omissions, 0);
  assert.equal(analysis.wordStats.extraWords, 0);
  assert.equal(analysis.wordStats.spacingErrors, 1);
  assert.equal(analysis.summary.fullMistakes, 0);
  assert.equal(analysis.summary.halfMistakes, 1);
  assert.equal(analysis.rows.filter(row => row.errorType === 'spacing-split').length, 1);
});

test('large linear-space alignment preserves a transposition across the Hirschberg midpoint', () => {
  const expectedWords = Array.from({ length: 2000 }, (_, index) => 'word' + index);
  const typedWords = expectedWords.slice();
  [typedWords[999], typedWords[1000]] = [typedWords[1000], typedWords[999]];
  const analysis = analyzeTyping(expectedWords.join(' '), typedWords.join(' '));

  assert.equal(analysis.wordStats.attemptedReferenceWords, 2000);
  assert.equal(analysis.wordStats.unattemptedWords, 0);
  assert.equal(analysis.wordStats.omissions, 0);
  assert.equal(analysis.wordStats.extraWords, 0);
  assert.equal(analysis.wordStats.substitutions, 0);
  assert.equal(analysis.wordStats.transpositionErrors, 1);
  assert.equal(analysis.summary.fullMistakes, 0);
  assert.equal(analysis.summary.halfMistakes, 1);
  assert.equal(analysis.rows.filter(row => row.errorType === 'transposition').length, 1);
});
