import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = path => readFile(new URL('../' + path, import.meta.url), 'utf8');

test('practice profile links use the examCode contract consumed by passage library', async () => {
  const practice = await read('src/components/practice.js');
  const passages = await read('src/components/passages.js');
  assert.match(practice, /\/passages\?examCode=/);
  assert.match(passages, /params\.get\('examCode'\)\s*\|\|\s*params\.get\('code'\)/);
  assert.match(practice, /params\.get\('profileId'\)/);
});

test('dashboard profile actions pass supported examId and result profile filters', async () => {
  const dashboard = await read('src/components/dashboard.js');
  const results = await read('src/components/results.js');
  assert.match(dashboard, /\/practice\?examId=/);
  assert.match(results, /requestedProfileId/);
  assert.match(results, /examination_profile_id\)===String\(requestedProfileId\)/);
});

test('legacy next-test route returns to a supported practice route', async () => {
  const worker = await read('src/index.js');
  assert.match(worker, /\/test\/:profileId\/next'.*?\/practice\?profileId=/);
});

test('exam detail distinguishes marks-based qualification from accuracy thresholds', async () => {
  const detail = await read('src/components/exam-detail.js');
  assert.match(detail, /delhi_police_hcm_config/);
  assert.match(detail, /ahc \|\| delhiPoliceHcm \? 'Marks-based qualification'/);
});
