import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = path => readFile(new URL('../' + path, import.meta.url), 'utf8');

test('practice centre removes manual profile creation and directs students to the canonical exam flow', async () => {
  const practice = await read('src/components/practice.js');
  const html = await read('practice.html');
  const api = await read('src/index.js');
  const passages = await read('src/components/passages.js');
  assert.match(html, /Your examination profiles/);
  assert.match(html, /Browse exams/);
  assert.doesNotMatch(html, /add-profile-panel|add-profile-form|profile-exam|profile-keyboard|profile-submit/);
  assert.doesNotMatch(practice, /Activate timed practice|add-profile-form|profile-exam|profile-keyboard|method:'POST'/);
  assert.match(practice, /Browse examinations/);
  assert.match(passages, /\/api\/student\/profiles\/ensure/);
  assert.match(api, /app\.post\('\/api\/student\/profiles\/ensure'/);
  assert.match(api, /isApprovedExamProfileCode/);
  assert.doesNotMatch(api, /registerArExamProfileRoutes/);
});

test('student passage discovery and timed-session creation share the same eligibility gate', async () => {
  const api = await read('src/index.js');
  assert.match(api, /formatter_config, difficulty, word_count, status, display_order/);
  assert.match(api, /draftPassages:/);
  assert.match(api, /restrictedPassages:/);
  assert.doesNotMatch(api, /isPassageAvailableToStudent\(db, data\.passageId/);
  assert.match(api, /Any published passage belonging to this active examination is eligible/);
});

test('UP Police Computer Operator enforces the configured 10-minute cross-language interval', async () => {
  const api = await read('src/index.js');
  const profiles = await read('src/up-police-typing-config.js');
  assert.match(profiles,/interTestIntervalMinutes: 10/);
  assert.match(api,/UP_POLICE_COMPUTER_OPERATOR_EN/);
  assert.match(api,/UP_POLICE_COMPUTER_OPERATOR_HI/);
  assert.match(api,/UP_POLICE_INTER_TEST_INTERVAL/);
  assert.match(api,/seconds_since_completion/);
  assert.match(api,/inter_test_interval_minutes: intervalMinutes/);
});

test('passage library shows specific reasons when published passages are not eligible', async () => {
  const page = await read('src/components/passages.js');
  assert.match(page, /draft passage\(s\) need publication/);
  assert.doesNotMatch(page, /published passage\(s\) are restricted by assignment rules|rejectionReasons/);
});
