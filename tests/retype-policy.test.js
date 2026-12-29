import assert from 'node:assert/strict';
import test from 'node:test';
import { analyzeTyping } from '../src/typing-evaluator.js';
import { isCompleteRetypePass } from '../src/retype-policy.js';

test('a fully typed but incorrect final word is still a complete passage for retyping', () => {
  const analysis = analyzeTyping('one two three', 'one two thrae');
  assert.equal(analysis.wordStats.unattemptedWords, 0);
  assert.equal(isCompleteRetypePass(analysis), true);
});

test('an incomplete final word cannot qualify a passage as complete for retyping', () => {
  const analysis = analyzeTyping('one two three', 'one two thre');
  assert.equal(analysis.wordStats.unattemptedWords, 0);
  assert.ok(analysis.rows.some(row => row.errorType === 'incomplete-word'));
  assert.equal(isCompleteRetypePass(analysis), false);
});

test('omitted words and empty attempts cannot be treated as completed retype passes', () => {
  assert.equal(isCompleteRetypePass(analyzeTyping('one two three', 'one two')), false);
  assert.equal(isCompleteRetypePass(analyzeTyping('one two three', '')), false);
});

test('frontend and server use the same complete-passage retype policy', async () => {
  const { readFile } = await import('node:fs/promises');
  const [frontend, server, legacy] = await Promise.all([
    readFile(new URL('../frontend/app/test.js', import.meta.url), 'utf8'),
    readFile(new URL('../src/index.js', import.meta.url), 'utf8'),
    readFile(new URL('../src/components/typing-test-engine.js', import.meta.url), 'utf8')
  ]);
  assert.match(frontend, /isCompleteRetypePass/);
  assert.match(server, /isCompleteRetypePass/);
  assert.match(legacy, /isCompleteRetypePass/);
  assert.match(server, /upPoliceProfile\?\.retypeAllowed === true/);
  assert.equal(server.split('upPoliceProfile?.retypeAllowed === true').length - 1, 2);
});

test('typing engine uses the shared complete-word policy for retype availability and activation', async () => {
  const { readFile } = await import('node:fs/promises');
  const engine = await readFile(new URL('../src/components/typing-test-engine.js', import.meta.url), 'utf8');
  assert.match(engine, /if\(!isCompleteRetypePass\(check\)\)/);
  assert.match(engine, /retypeReady=isCompleteRetypePass\(check\)/);
});
