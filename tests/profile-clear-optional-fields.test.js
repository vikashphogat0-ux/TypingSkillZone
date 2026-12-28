import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('profile API accepts explicit nulls for optional fields so users can clear saved details', async () => {
  const source = await readFile(new URL('../src/index.js', import.meta.url), 'utf8');
  const schema = source.slice(source.indexOf('const profileUpdateSchema ='), source.indexOf('const profileSchema ='));
  for (const field of ['mobile', 'dateOfBirth', 'gender', 'state', 'district', 'address', 'candidateCategory']) {
    assert.match(schema, new RegExp('\\b' + field + ':'));
    const fieldDefinition = schema.slice(schema.indexOf(field + ':'), schema.indexOf(field + ':') + 400);
    assert.ok(fieldDefinition.includes('.nullable().optional()'), field + ' must accept null when cleared');
  }
  assert.match(source, /values\.push\(data\[field\] \|\| null\)/);
});

test('profile form sends null for cleared optional fields instead of dropping them', async () => {
  const source = await readFile(new URL('../src/components/profile.js', import.meta.url), 'utf8');
  assert.match(source, /for \(const key of \['mobile','dateOfBirth','gender','candidateCategory','state','district','address'\]\)/);
  assert.match(source, /if \(payload\[key\] === ''\) payload\[key\] = null/);
  assert.doesNotMatch(source, /Object\.keys\(payload\)\.forEach\(key=>\{if\(payload\[key\]===''\)delete payload\[key\];\}\)/);
});

test('profile name input respects the API 100-character maximum', async () => {
  const page = await readFile(new URL('../profile.html', import.meta.url), 'utf8');
  assert.match(page, /id="account-name"[^>]*maxlength="100"/);
  assert.match(page, /id="account-candidate-category"/);
  assert.match(page, /candidate category/iu);
});
