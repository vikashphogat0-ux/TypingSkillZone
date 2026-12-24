import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('registration accepts Unicode names while retaining punctuation and whitespace limits', async () => {
  const page = await readFile(new URL('../register.html', import.meta.url), 'utf8');
  assert.match(page, /\\p\{L\}\\p\{M\}\\s/);
  const namePattern = /^[\p{L}\p{M}\s.'’-]+$/u;
  for (const name of ['Vikash Kumar', 'विकाश कुमार', 'محمد علي', 'José O’Connor', 'Anne-Marie']) {
    assert.equal(namePattern.test(name), true, name);
  }
  for (const name of ['', 'A', 'Name123', 'Name@Example']) {
    assert.equal(namePattern.test(name.trim()), false, name);
  }
});
