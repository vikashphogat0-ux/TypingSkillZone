import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = path => readFile(new URL('../' + path, import.meta.url), 'utf8');

test('free practice is exposed for every active examination profile without changing timed mode policy', async () => {
  const [library, engine] = await Promise.all([read('src/components/passages.js'), read('src/components/typing-test-engine.js')]);
  assert.match(library, /actions\.append\(practice\)/);
  assert.doesNotMatch(library, /if\(!exam\.aiims_cre_config|isDelhiPoliceHcm/);
  assert.match(engine, /Free practice is available on every active profile/);
  assert.match(engine, /if\(mode!=='practice'\)displayMode=resolvePracticeInputMode/);
});

test('free practice attempts are always diagnostic and can never record an exam qualification', async () => {
  const api = await read('src/index.js');
  assert.match(api, /if \(record\.attempt_mode === 'practice'\) \{\s*score\.practiceOnly = true;\s*score\.qualified = false;/);
  assert.match(api, /qualification: score\.practiceOnly \? 'Practice Only'/);
});

test('paid-plan passage assignments cannot restrict the current free-access service', async () => {
  const api = await read('src/index.js');
  const start = api.indexOf('async function isPassageAvailableToStudent');
  const end = api.indexOf('\n}', start);
  const access = api.slice(start, end);
  assert.match(access, /target_type <> 'plan'/);
  assert.doesNotMatch(access, /target_type = 'plan'/);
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
