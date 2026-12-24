import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('registration displays the backend verification error instead of masking attempt limits', async () => {
  const page = await readFile(new URL('../register.html', import.meta.url), 'utf8');
  assert.match(page, /showError\('otp', error\.message \|\| 'Unable to verify your email\. Please try again\.'\)/);
  assert.doesNotMatch(page, /showError\('otp', 'Invalid code\. Please try again\.'\)/);
});
