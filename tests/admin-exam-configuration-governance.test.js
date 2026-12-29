import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const read = file => fs.readFileSync(path.join(process.cwd(), file), 'utf8');

test('admin examination screen is edit-only for the approved profile catalogue', () => {
  const html = read('admin-exams.html');
  const js = read('src/components/admin-exams.js');
  assert.doesNotMatch(html, /Add examination|Create or update stored configuration|>Save exam</);
  assert.match(html, /Edit approved examination/);
  assert.match(js, /if\(!id\)\{setMessage\('Select an existing approved examination/);
  assert.match(js, /api\('\/api\/admin\/exams\/'\+id,\{method:'PATCH'/);
  assert.doesNotMatch(js, /method:id\?'PATCH':'POST'/);
});

test('admin API refuses new examination records even when an approved code is supplied', () => {
  const source = read('src/index.js');
  assert.match(source, /app\.post\('\/api\/admin\/exams',[\s\S]{0,300}Creating examination profiles is disabled[\s\S]{0,100}405/);
  assert.match(source, /app\.patch\('\/api\/admin\/exams\/:examId'/);
});
