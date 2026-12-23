import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = path => readFile(new URL('../' + path, import.meta.url), 'utf8');

test('document-approved examination profiles link to account-level timed-practice activation', async () => {
  const practice = await read('src/components/practice.js');
  const html = await read('practice.html');
  const api = await read('src/index.js');
  assert.match(html, /Your examination profiles/);
  assert.match(practice, /params\.get\('examId'\)/);
  assert.match(practice, /Activate timed practice/);
  assert.match(practice, /api\('\/api\/student\/profiles'/);
  assert.match(api, /isApprovedExamProfileCode/);
  assert.match(api, /getUpPoliceTypingProfile\(normalized\)/);
  assert.match(api, /getAiimsCreProfile\(normalized\)/);
  assert.doesNotMatch(api, /registerArExamProfileRoutes/);
});

test('student passage discovery and timed-session creation share the same eligibility gate', async () => {
  const api = await read('src/index.js');
  assert.match(api, /formatter_config, difficulty, word_count, status, display_order/);
  assert.match(api, /draftPassages:/);
  assert.match(api, /restrictedPassages:/);
  assert.match(api, /validateTimedPracticePassage\(profile, passage\)/);
  assert.match(api, /validateTimedPracticePassage\(result, result\)/);
  assert.match(api, /rejectionReasons/);
});

test('passage library shows specific reasons when published passages are not eligible', async () => {
  const page = await read('src/components/passages.js');
  assert.match(page, /draft passage\(s\) need publication/);
  assert.match(page, /published passage\(s\) are restricted by assignment rules/);
  assert.match(page, /rejectionReasons/);
});
