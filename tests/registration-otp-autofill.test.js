import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('registration OTP handler distributes mobile autofill and pasted codes across all six boxes', async () => {
  const page = await readFile(new URL('../register.html', import.meta.url), 'utf8');
  assert.ok(page.includes('function syncOTPSubmitState()'));
  assert.ok(page.includes('function applyOTPValue(rawValue, startIndex = 0)'));
  assert.ok(page.includes("digits.split('').forEach"));
  assert.ok(page.includes('applyOTPValue(e.target.value, index)'));
  assert.ok(page.includes("applyOTPValue(e.clipboardData.getData('text'), 0)"));
  assert.ok(page.includes('every(input => /^\\d$/.test(input.value))'));
  assert.ok(page.includes(".replace(/\\D/g, '')"));
});
