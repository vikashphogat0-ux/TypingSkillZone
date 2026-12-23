import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { AHC_TYPING_PROFILES } from '../src/ahc-typing-config.js';

test('AHC public catalogue is served through approved examination profiles', async () => {
  const api=await readFile(new URL('../src/index.js',import.meta.url),'utf8');
  assert.match(api,/getAhcTypingProfile\(normalized\)/);
  assert.match(api,/filter\(exam => isApprovedExamProfileCode\(exam\.code\)\)/);
  assert.match(api,/ahc_typing_config/);
  assert.doesNotMatch(api,/registerArExamProfileRoutes|\/api\/popular-exams/);
  assert.equal(Object.keys(AHC_TYPING_PROFILES).length,5);
});

test('AHC migration reactivates only the document-listed AHC practice codes', async () => {
  const migration=await readFile(new URL('../migrations/0026_document_scoped_exam_profiles.sql',import.meta.url),'utf8');
  for(const code of Object.keys(AHC_TYPING_PROFILES)) assert.ok(migration.includes(code),code);
  assert.match(migration,/UPDATE examinations SET status = 'active'/);
  assert.match(migration,/WHERE code NOT IN/);
  assert.doesNotMatch(migration,/\b(DROP|TRUNCATE|DELETE FROM)\b/i);
});

test('AR Typing Platform catalogue remains retired while AHC native profiles remain active', async () => {
  const api=await readFile(new URL('../src/index.js',import.meta.url),'utf8');
  const migration=await readFile(new URL('../migrations/0024_native_ready_exam_profiles.sql',import.meta.url),'utf8');
  const scoped=await readFile(new URL('../migrations/0026_document_scoped_exam_profiles.sql',import.meta.url),'utf8');
  assert.doesNotMatch(api,/registerArExamProfileRoutes/);
  assert.match(migration,/UPDATE exam_popular_groups SET is_active = 0 WHERE source_platform = 'AR Typing Platform'/);
  assert.match(scoped,/AHC_JA_PA_EN/);
});
