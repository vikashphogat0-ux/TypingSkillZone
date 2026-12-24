import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('registration response describes the six-digit verification code rather than a nonexistent link', async () => {
  const api = await readFile(new URL('../src/index.js', import.meta.url), 'utf8');
  assert.match(api, /Check your email for the 6-digit verification code/);
  assert.match(api, /code expires in 24 hours and can be used only once/);
  assert.doesNotMatch(api, /Check your email for a verification link/);
});
