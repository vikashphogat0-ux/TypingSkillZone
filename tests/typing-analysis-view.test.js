import test from 'node:test';
import assert from 'node:assert/strict';
import { errorLabel } from '../src/components/typing-analysis-view.js';

test('result report distinguishes full omissions, extras and incomplete words', () => {
  assert.equal(errorLabel({ status: 'missing' }), 'OMITTED WORD · FULL');
  assert.equal(errorLabel({ status: 'extra' }), 'EXTRA WORD · FULL');
  assert.equal(errorLabel({ status: 'wrong', errorType: 'incomplete-word' }), 'INCOMPLETE WORD · FULL');
});

test('result report labels spacing, transposition, capitalization and punctuation separately', () => {
  assert.equal(errorLabel({ status: 'partial', errorType: 'spacing-merge' }), 'SPACING ERROR · HALF');
  assert.equal(errorLabel({ status: 'partial', errorType: 'spacing-split' }), 'SPACING ERROR · HALF');
  assert.equal(errorLabel({ status: 'partial', errorType: 'transposition' }), 'WORD TRANSPOSITION · HALF');
  assert.equal(errorLabel({ status: 'partial', errorType: 'capitalization' }), 'CAPITALIZATION · HALF');
  assert.equal(errorLabel({ status: 'partial', errorType: 'punctuation' }), 'PUNCTUATION · HALF');
  assert.equal(errorLabel({ status: 'partial', errorType: 'case-and-punctuation' }), 'CASE + PUNCTUATION · HALF');
  assert.equal(errorLabel({ status: 'partial', errorType: 'spelling' }), 'SPELLING ERROR · HALF');
});

test('result report falls back to full wrong-word label and ignores correct rows', () => {
  assert.equal(errorLabel({ status: 'wrong', errorType: 'substitution' }), 'WRONG WORD · FULL');
  assert.equal(errorLabel({ status: 'correct', errorType: null }), '');
});
