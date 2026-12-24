import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('forgot-password requests preserve HTTP status and backend error details', async () => {
  const page = await readFile(new URL('../forgot-password.html', import.meta.url), 'utf8');
  assert.match(page, /error\.status = response\.status/);
  assert.match(page, /error\.data = result/);
  assert.match(page, /showError\('email', error\.message \|\| 'Unable to process the request right now\. Please try again\.'\)/);
});

test('forgot-password resend reports generic server response or actionable failure accessibly', async () => {
  const page = await readFile(new URL('../forgot-password.html', import.meta.url), 'utf8');
  assert.match(page, /id="resend-reset-message" class="form-hint" role="status" aria-live="polite"/);
  assert.match(page, /statusMessage\.textContent = result\.message \|\|/);
  assert.match(page, /statusMessage\.textContent = error\.message \|\|/);
});
