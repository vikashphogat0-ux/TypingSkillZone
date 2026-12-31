import test from 'node:test';
import assert from 'node:assert/strict';
import { errorLabel } from '../src/components/typing-analysis-view.js';

test('profile-normalized full mistakes take precedence over generic partial diagnostic labels', () => {
  assert.equal(errorLabel({ status: 'wrong', errorType: 'transposition' }), 'WRONG WORD · FULL');
  assert.equal(errorLabel({ status: 'wrong', errorType: 'spelling' }), 'WRONG WORD · FULL');
  assert.equal(errorLabel({ status: 'partial', errorType: 'transposition' }), 'WORD TRANSPOSITION · HALF');
  assert.equal(errorLabel({ status: 'partial', errorType: 'spelling' }), 'SPELLING ERROR · HALF');
});

test('omissions, insertions and incomplete words remain full mistakes in the result report', () => {
  assert.equal(errorLabel({ status: 'missing', errorType: 'omission' }), 'OMITTED WORD · FULL');
  assert.equal(errorLabel({ status: 'extra', errorType: 'insertion' }), 'EXTRA WORD · FULL');
  assert.equal(errorLabel({ status: 'wrong', errorType: 'incomplete-word' }), 'INCOMPLETE WORD · FULL');
});
