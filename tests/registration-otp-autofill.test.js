import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('registration OTP handler distributes mobile autofill and pasted codes across all six boxes', async () => {
  const page = await readFile(new URL('../register.html', import.meta.url), 'utf8');
  const helper = page.match(/function syncOTPSubmitState\\(\\) \\{[\\s\\S]*?function setupOTPInputs\\(\\)/);
  assert.ok(helper, 'shared OTP distribution helpers must exist');
  assert.match(helper[0], /function applyOTPValue\\(rawValue, startIndex = 0\\)/);
  assert.match(helper[0], /digits\\.split\\(''\\)\\.forEach/);
  assert.match(helper[0], /syncOTPSubmitState\\(\\)/);
  assert.match(page, /applyOTPValue\\(e\\.target\\.value, index\\)/);
  assert.match(page, /applyOTPValue\\(e\\.clipboardData\\.getData\\('text'\\), 0\\)/);
  assert.match(page, /every\\(input => \\/\\^\\\\d\\$\\/\\.test\\(input\\.value\\)\\)/);
});
