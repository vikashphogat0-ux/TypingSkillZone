import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const root = new URL('../', import.meta.url);
const read = path => readFile(new URL(path, root), 'utf8');

test('exam catalogue has one canonical active-examination directory', async () => {
  const html = await read('exams.html');
  assert.match(html, /id="exam-grid"/);
  assert.doesNotMatch(html, /id="ar-exam-catalogue"/);
  assert.doesNotMatch(html, /ar-exam-catalogue\.js/);
});

test('exam detail routes signed-in students directly to its published passages', async () => {
  const script = await read('src/components/exam-detail.js');
  assert.match(script, /\/passages\?examCode=/);
  assert.doesNotMatch(script, /token \? '\/practice'/);
});

test('passage workflow silently ensures the student profile from the selected exam', async () => {
  const api = await read('src/index.js');
  const script = await read('src/components/passages.js');
  const page = await read('passages.html');
  assert.match(api, /app\.post\('\/api\/student\/profiles\/ensure'/);
  assert.match(api, /SELECT id, language, keyboard, code, profile_configuration FROM examinations WHERE id = \? AND status = 'active'/);
  assert.match(script, /\/api\/student\/profiles\/ensure/);
  assert.match(script, /\/api\/practice\/passages\?profileId=/);
  assert.doesNotMatch(page, /passage-profile-select/);
  assert.doesNotMatch(script, /Create an examination profile/);
});

test('published passages retain exam-specific modes and the same passage identity', async () => {
  const script = await read('src/components/passages.js');
  assert.match(script, /getModePolicy/);
  assert.match(script, /getPracticeInputPolicy/);
  assert.match(script, /function getModePolicy\(\)\{return getPracticeInputPolicy\(exam\);\}/);
  assert.match(script, /\/test\//);
  assert.match(script, /passage-'\+passage\.id/);
  assert.match(script, /params\.get\('passageId'\)/);
});

test('student shell redirects platform administrators to the admin workspace', async () => {
  const script = await read('src/components/student-shell.js');
  assert.match(script, /SUPER_ADMIN/);
  assert.match(script, /location\.replace\('\/admin'\)/);
});

test('result detail offers return to the same exam passage section', async () => {
  const page = await read('result-detail.html');
  const script = await read('src/components/result-detail.js');
  assert.match(page, /id="result-detail-passages"/);
  assert.match(script, /\/passages\?examCode=/);
  assert.match(script, /passageId=/);
});
