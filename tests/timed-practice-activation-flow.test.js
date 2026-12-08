import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = path => readFile(new URL('../' + path, import.meta.url), 'utf8');

test('source examination profiles link every native variant to account-level timed-practice activation', async () => {
  const detail = await read('src/components/ar-exam-profile.js');
  const practice = await read('src/components/practice.js');
  const html = await read('ar-exam-profile.html');
  assert.match(html, /ar-profile-activation-actions/);
  assert.match(detail, /practice\?examId=/);
  assert.match(detail, /compatibility\.nativePracticeProfiles/);
  assert.match(practice, /params\.get\('examId'\)/);
  assert.match(practice, /Activate timed practice/);
  assert.match(practice, /api\('\/api\/student\/profiles'/);
});

test('student passage discovery and timed-session creation share the same eligibility gate', async () => {
  const api = await read('src/index.js');
  assert.match(api, /formatter_config, difficulty, word_count, status, display_order/);
  assert.match(api, /availability\.draftPassages/);
  assert.match(api, /availability\.restrictedPassages/);
  assert.match(api, /validateTimedPracticePassage\(profile, passage\)/);
  assert.match(api, /validateTimedPracticePassage\(result, result\)/);
  assert.match(api, /rejectionReasons/);
});

test('passage library shows specific reasons when published passages are not eligible', async () => {
  const page = await read('src/components/passages.js');
  assert.match(page, /draft passage\(s\) still need publication/);
  assert.match(page, /restricted by assignment rules/);
  assert.match(page, /fail this exam/);
});
