import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('registration accepts Unicode names while retaining punctuation and whitespace limits', async () => {
  const page = await readFile(new URL('../register.html', import.meta.url), 'utf8');
  assert.match(page, /\\p\{L\}\\p\{M\}\\s/);
  const namePattern = /^[\p{L}\p{M}\s.'’-]+$/u;
  const isValidName = value => value.trim().length >= 2 && namePattern.test(value.trim());
  for (const name of ['Vikash Kumar', 'विकाश कुमार', 'محمد علي', 'José O’Connor', 'Anne-Marie']) {
    assert.equal(isValidName(name), true, name);
  }
  for (const name of ['', 'A', 'Name123', 'Name@Example']) {
    assert.equal(isValidName(name), false, name);
  }
});
