import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('registration preserves HTTP status and structured API error details', async () => {
  const page = await readFile(new URL('../register.html', import.meta.url), 'utf8');
  assert.match(page, /error\.status = response\.status/);
  assert.match(page, /error\.data = result/);
});

test('verification displays backend attempt-limit errors and guides users to resend', async () => {
  const page = await readFile(new URL('../register.html', import.meta.url), 'utf8');
  assert.match(page, /const attemptsExhausted = error\.status === 429 \|\| error\.data\?\.attemptsRemaining === 0/);
  assert.match(page, /message \+ ' Request a new code when the resend cooldown ends\.'/);
  assert.match(page, /showError\('otp', attemptsExhausted/);
  assert.match(page, /syncOTPSubmitState\(\)/);
});

test('successful verification-code resend clears the previous OTP error', async () => {
  const page = await readFile(new URL('../register.html', import.meta.url), 'utf8');
  assert.match(page, /await apiRequest\('\/api\/auth\/resend-verification',[\s\S]*?clearError\('otp'\);[\s\S]*?startResendTimer\(\);/);
});
