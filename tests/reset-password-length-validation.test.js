import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('reset password form enforces the backend 128-character password limit', async () => {
  const page = await readFile(new URL('../reset-password.html', import.meta.url), 'utf8');
  assert.match(page, /id="password"[^>]*maxlength="128"/);
  assert.match(page, /id="confirmPassword"[^>]*maxlength="128"/);
  assert.match(page, /value\.length > 128/);
  assert.match(page, /Password must be 128 characters or fewer/);
});

test('reset password length validation remains aligned with the API minimum', async () => {
  const page = await readFile(new URL('../reset-password.html', import.meta.url), 'utf8');
  assert.match(page, /value\.length < 8/);
  assert.match(page, /Password must be at least 8 characters/);
});
