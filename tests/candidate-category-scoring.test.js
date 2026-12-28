import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = path => readFile(new URL('../' + path, import.meta.url), 'utf8');

test('candidate category is optional account data and is saved to users', async () => {
  const api = await read('src/index.js');
  const profile = await read('src/components/profile.js');
  const page = await read('profile.html');
  assert.match(api, /candidateCategory: z\.enum\(\['UR', 'EWS', 'OBC', 'SC', 'ST', 'ESM', 'OH', 'HH', 'VH', 'PWD-OTHERS'\]\)\.nullable\(\)\.optional\(\)/);
  assert.match(api, /candidateCategory: 'candidate_category'/);
  assert.match(api, /candidate_category, role, status, created_at FROM users/);
  assert.match(profile, /candidateCategory:\$\('#account-candidate-category'\)\.value/);
  assert.match(profile, /'candidateCategory'/);
  assert.match(page, /id="account-candidate-category"/);
  assert.match(page, /Optional for other exams/);
});

test('candidate category is snapshotted into timed attempts and passed to both evaluators', async () => {
  const api = await read('src/index.js');
  const engine = await read('src/components/typing-test-engine.js');
  assert.match(api, /u\.candidate_category FROM student_profiles sp JOIN examinations e ON e\.id = sp\.exam_id JOIN users u ON u\.id = sp\.user_id/);
  assert.match(api, /candidate_category: profile\.candidate_category \|\| null/);
  assert.match(api, /u\.candidate_category, e\.code AS exam_code/);
  assert.match(api, /candidateCategory: record\.candidate_category \|\| record\.category \|\| null/);
  assert.match(engine, /candidateCategory:passage\.candidate_category\|\|null/);
  assert.match(engine, /candidateCategory:testConfig\.candidateCategory/);
});

test('category-specific result state is retained in the saved scoring result', async () => {
  const api = await read('src/index.js');
  const native = await read('src/native-exam-profiles.js');
  assert.match(api, /category_used: score\.categoryUsed \?\? null/);
  assert.match(api, /category_required: score\.categoryRequired === true/);
  assert.match(api, /category_status: score\.categoryStatus \?\? null/);
  assert.match(native, /categoryRequired: Boolean\(profile\.errorLimitsByCategory\)/);
  assert.match(native, /categoryStatus:.*not-set/);
});

test('candidate-category migration adds only a nullable constrained column', async () => {
  const migration = await read('migrations/0039_add_candidate_category.sql');
  assert.match(migration, /ALTER TABLE users\s+ADD COLUMN candidate_category TEXT/);
  for (const category of ['UR','EWS','OBC','SC','ST','ESM','OH','HH','VH','PWD-OTHERS']) {
    assert.ok(migration.includes("'" + category + "'"), category);
  }
  assert.doesNotMatch(migration, /DROP|TRUNCATE|DELETE/i);
});
