import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { hasReachedRetypeBoundary, isBlockedPasteInputType, resultErrorLabel } from '../frontend/app/test.js';

test('retype completion alignment is deferred until the final reference word is reached', () => {
  assert.equal(hasReachedRetypeBoundary('one two three', 4, 'four'), false);
  assert.equal(hasReachedRetypeBoundary('one two three fou', 4, 'four'), false);
  assert.equal(hasReachedRetypeBoundary('one two three four', 4, 'four'), true);
  assert.equal(hasReachedRetypeBoundary('one two three incorrect ', 4, 'four'), true);
  assert.equal(hasReachedRetypeBoundary('one two three incorrect', 4, 'four'), false);
});

test('paste and drop insertion types are explicitly blocked by profile policy', () => {
  assert.equal(isBlockedPasteInputType('insertFromPaste'), true);
  assert.equal(isBlockedPasteInputType('insertFromDrop'), true);
  assert.equal(isBlockedPasteInputType('insertFromYank'), true);
  assert.equal(isBlockedPasteInputType('insertText'), false);
  assert.equal(isBlockedPasteInputType('insertCompositionText'), false);
});


test('canonical result report preserves profile-promoted full mistake classifications', () => {
  assert.equal(resultErrorLabel({ status: 'wrong', errorType: 'spelling' }), 'SPELLING ERROR · FULL');
  assert.equal(resultErrorLabel({ status: 'wrong', errorType: 'transposition' }), 'WORD TRANSPOSITION · FULL');
  assert.equal(resultErrorLabel({ status: 'partial', errorType: 'spelling' }), 'SPELLING ERROR · HALF');
  assert.equal(resultErrorLabel({ status: 'partial', errorType: 'transposition' }), 'WORD TRANSPOSITION · HALF');
  assert.equal(resultErrorLabel({ status: 'wrong', errorType: 'substitution' }), 'WRONG WORD · FULL');
});


test('canonical typing hot path caches reference nodes instead of sweeping the DOM on every key', async () => {
  const source = await readFile(new URL('../frontend/app/test.js', import.meta.url), 'utf8');
  assert.match(source, /let referenceWordNodes=Array\.from\(document\.querySelectorAll\("#reference-text \.reference-word"\)\)/);
  assert.match(source, /activeReferenceNode\?\.classList\.remove\("is-current"\)/);
  assert.doesNotMatch(source, /document\.querySelectorAll\("\.reference-word\.is-current"\)/);
});
