import test from 'node:test';
import assert from 'node:assert/strict';
import { hasReachedRetypeBoundary, isBlockedPasteInputType } from '../frontend/app/test.js';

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
