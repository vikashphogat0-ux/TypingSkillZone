import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('failed server timer start exposes the pause recovery UI and preserves retry state', async () => {
  const source = await readFile(new URL('../src/components/typing-test-engine.js', import.meta.url), 'utf8');
  const startTimer = source.slice(source.indexOf('async function startTimer()'), source.indexOf('function pauseTimer()'));
  assert.match(startTimer, /state\.serverStartPromise=null;\s*state\.status='paused';/);
  assert.match(startTimer, /elements\.pauseOverlay\.hidden=false;/);
  assert.match(startTimer, /setAttribute\('aria-hidden','false'\)/);
  assert.match(startTimer, /Time remaining:/);
  assert.match(startTimer, /Resume to retry the server start/);
});

test('resume always retries or restarts the server-authoritative timer', async () => {
  const source = await readFile(new URL('../src/components/typing-test-engine.js', import.meta.url), 'utf8');
  const resume = source.slice(source.indexOf('function resumeTest()'), source.indexOf('async function saveResult'));
  assert.match(resume, /if\(state\.status!=='paused'\)return;/);
  assert.match(resume, /startTimer\(\);/);
  assert.doesNotMatch(resume, /if\(state\.startTime\)startTimer\(\)/);
});
