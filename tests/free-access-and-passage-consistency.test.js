import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = path => readFile(new URL('../' + path, import.meta.url), 'utf8');

test('all student passage launches are timed-only by default on every profile', async () => {
  const [library, engine, api] = await Promise.all([read('src/components/passages.js'), read('src/components/typing-test-engine.js'), read('src/index.js')]);
  assert.match(library, /Start timed test/);
  assert.doesNotMatch(library, /Free practice|mode=practice/);
  assert.match(engine, /let mode=requestedMock\?'mock':'exam'/);
  assert.doesNotMatch(engine, /mode\s*===\s*['"]practice|mode\s*!==\s*['"]practice|Start free practice|Free practice is ready/);
  assert.match(api, /Every published passage for this examination is visible to every student/);
});

test('new student sessions accept timed exam or mock modes only', async () => {
  const api = await read('src/index.js');
  assert.match(api, /attemptMode: z\.enum\(\['exam', 'mock'\]\)\.default\('exam'\)/);
  assert.match(api, /const attemptMode = data\.attemptMode === 'mock' \? 'mock' : 'exam'/);
  assert.match(api, /qualification: score\.attemptStatus === 'insufficient-attempt' \? 'Insufficient Attempt' : score\.practiceOnly \? 'Practice Only'/);
});

test('published passages are not hidden by legacy assignment or compatibility filters', async () => {
  const api = await read('src/index.js');
  const start = api.indexOf("app.get('/api/practice/passages',");
  const end = api.indexOf("app.get('/api/practice/passages/:passageId'", start);
  const listing = api.slice(start, end);
  assert.doesNotMatch(listing, /isPassageAvailableToStudent/);
  assert.doesNotMatch(listing, /validateTimedPracticePassage/);
  assert.match(listing, /passage.status !== 'published'/);
  const detail = api.slice(end, api.indexOf("app.get('/api/admin/me'", end));
  assert.doesNotMatch(detail, /isPassageAvailableToStudent|validateTimedPracticePassage/);
});

test('Passage Studio and server share one authoritative profile-specific validator', async () => {
  const [admin, api, validator] = await Promise.all([
    read('src/components/admin-passages.js'), read('src/index.js'), read('src/passage-validation.js')
  ]);
  assert.match(admin, /import \{ validateExamPassageRules \} from '\.\.\/passage-validation\.js'/);
  assert.match(api, /import \{ validateExamPassageRules \} from '\.\/passage-validation\.js'/);
  for (const rule of ['validateDelhiPoliceHcmPassage','validateDelhiPoliceAwotpoPassage','validateAhcTypingPassage','validateUpPoliceTypingPassage','validateNativeExamPassage','validateConfiguredTimedPracticePassage']) {
    assert.ok(validator.includes(rule), 'shared validator includes ' + rule);
  }
});

test('student Passage Library receives and displays resolved family and native requirements', async () => {
  const [api, library] = await Promise.all([read('src/index.js'), read('src/components/passages.js')]);
  assert.match(api, /profile\.native_exam_config = nativeExamConfig/);
  assert.match(api, /profile\.delhi_police_hcm_config/);
  assert.match(api, /profile\.up_police_typing_config/);
  assert.match(api, /keystroke_count: keystrokeCount/);
  assert.match(api, /passage_word_count: passageWordCount/);
  assert.match(library, /native\.minimumKeystrokesPerHour/);
  assert.match(library, /delhi\.minimum_words/);
  assert.match(library, /up\.accuracy_threshold/);
});

test('public pricing and subscription pages clearly announce free access and no active paid restrictions', async () => {
  const [pricing, subscription] = await Promise.all([read('pricing.html'), read('subscription.html')]);
  assert.match(pricing, /currently free for every student/);
  assert.match(pricing, /Paid plans, premium passage locks and subscription payments are not enabled/);
  assert.match(subscription, /All features are currently free/);
  assert.match(subscription, /Paid subscriptions and premium restrictions are not active/);
});


test('Passage Studio profile guidance derives readiness from the shared validator and configured durations', async () => {
  const admin = await read('src/components/admin-passages.js');
  assert.match(admin, /valid=Boolean\(exam\)&&!validateExamPassageRules\(exam,examText\(\),format\(\),currentItem\(\)\?\.formatterConfig\|\|defaults\)/);
  assert.match(admin, /aiims\.durationSeconds\/60/);
  assert.match(admin, /upPolice\.durationSeconds\/60/);
});
