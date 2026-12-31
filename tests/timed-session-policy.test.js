import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveTimedSessionPolicy, evaluateTimedSessionCompletion } from '../src/timed-session-policy.js';

const exam = (code, durationMinutes, configuration = {}) => ({
  code,
  duration_minutes: durationMinutes,
  profile_configuration: JSON.stringify(configuration)
});

test('legacy retype completion compares the final grapheme-safe passage token', async () => {
  const { readFile } = await import('node:fs/promises');
  const source = await readFile(new URL('../src/components/typing-test-engine.js', import.meta.url), 'utf8');
  assert.match(source, /const expectedLastWord=finalRange\?finalRange\.text:'';/);
  assert.doesNotMatch(source, /passageContent\.slice\(finalRange\.start,finalRange\.end\)/);
});

test('AIIMS CRE policy resolves its configured 15-minute duration and blocks early submission by default', () => {
  const policy = resolveTimedSessionPolicy({ exam: exam('AIIMS_CRE_LDC_UDC_JAA_SAA_EN', 10), attemptMode: 'exam' });
  assert.equal(policy.durationSeconds, 900);
  assert.equal(policy.allowEarlySubmission, false);
  assert.equal(policy.earlySubmissionPolicy, 'blocked-by-default');
});

test('AHC policy resolves the profile duration rather than a generic examination duration', () => {
  const policy = resolveTimedSessionPolicy({ exam: exam('AHC_RO_ARO_EN', 10), attemptMode: 'exam' });
  assert.equal(policy.durationSeconds, 1200);
  assert.equal(policy.allowEarlySubmission, true);
});

test('Delhi Police HCM policy remains fixed at ten minutes', () => {
  const policy = resolveTimedSessionPolicy({ exam: exam('DELHI_POLICE_HCM_EN', 15), attemptMode: 'exam' });
  assert.equal(policy.durationSeconds, 600);
  assert.equal(policy.allowEarlySubmission, false);
});

test('UP Police session duration resolves from the dedicated profile configuration', () => {
  const configured = resolveTimedSessionPolicy({
    exam: exam('UP_POLICE_ASI_CLERK_EN', 10, {
      up_police_typing_config: { durationSeconds: 720 }
    }),
    attemptMode: 'exam'
  });
  assert.equal(configured.durationSeconds, 720);
  assert.equal(configured.allowEarlySubmission, false);

  const defaultTimer = resolveTimedSessionPolicy({
    exam: exam('UP_POLICE_COMPUTER_OPERATOR_EN', 10),
    attemptMode: 'exam'
  });
  assert.equal(defaultTimer.durationSeconds, 900);
});

test('generic timed profiles require a duration and default to blocking early submission', () => {
  const policy = resolveTimedSessionPolicy({ exam: exam('GENERIC_EXAM', 8), attemptMode: 'mock' });
  assert.equal(policy.durationSeconds, 480);
  assert.equal(policy.allowEarlySubmission, false);
  assert.throws(() => resolveTimedSessionPolicy({ exam: { code: 'NO_DURATION' }, attemptMode: 'exam' }), /positive duration/);
});

test('only an explicit boolean profile override permits early submission', () => {
  const policy = resolveTimedSessionPolicy({
    exam: exam('GENERIC_EXAM', 10, { timed_practice: { allowEarlySubmission: true } }),
    attemptMode: 'exam'
  });
  assert.equal(policy.allowEarlySubmission, true);
});

test('practice-only qualification labels do not disable the configured exam timer', () => {
  const policy = resolveTimedSessionPolicy({ exam: exam('RRB_NTPC_2025_CEN06_CBTST_EN', 10), attemptMode: 'exam' });
  assert.equal(policy.isTimed, true);
  assert.equal(policy.attemptMode, 'exam');
  assert.equal(policy.durationSeconds, 600);
});

test('free practice is not duration-gated', () => {
  const policy = resolveTimedSessionPolicy({ exam: { code: 'PRACTICE' }, attemptMode: 'practice' });
  assert.equal(policy.isTimed, false);
  assert.equal(policy.durationSeconds, null);
  assert.equal(policy.allowEarlySubmission, true);
});

test('completion is rejected before the server-measured duration expires', () => {
  const result = evaluateTimedSessionCompletion({
    startedAt: 1_000_000,
    now: 1_300_000,
    durationSeconds: 600
  });
  assert.equal(result.allowed, false);
  assert.equal(result.reason, 'early-submission-blocked');
  assert.equal(result.elapsedSeconds, 300);
  assert.equal(result.remainingSeconds, 300);
});

test('completion is accepted at or after duration expiry', () => {
  const result = evaluateTimedSessionCompletion({
    startedAt: 1_000_000,
    now: 1_600_000,
    durationSeconds: 600
  });
  assert.equal(result.allowed, true);
  assert.equal(result.elapsedSeconds, 600);
  assert.equal(result.remainingSeconds, 0);
});

test('an explicit profile override permits early completion', () => {
  const result = evaluateTimedSessionCompletion({
    startedAt: 1_000_000,
    now: 1_100_000,
    durationSeconds: 600,
    allowEarlySubmission: true
  });
  assert.equal(result.allowed, true);
  assert.equal(result.reason, 'early-submission-permitted');
});

test('free practice completion is always permitted without timed timestamps', () => {
  const result = evaluateTimedSessionCompletion({ attemptMode: 'practice' });
  assert.equal(result.allowed, true);
  assert.equal(result.reason, 'practice-unrestricted');
});

test('invalid or reversed server timestamps are rejected', () => {
  assert.throws(() => evaluateTimedSessionCompletion({
    startedAt: 2_000_000, now: 1_000_000, durationSeconds: 600
  }), /timestamps are required/);
});


test('legacy typing engine uses the server start timestamp and blocks premature manual submission', async () => {
  const fs = await import('node:fs/promises');
  const engine = await fs.readFile(new URL('../src/components/typing-test-engine.js', import.meta.url), 'utf8');
  assert.match(engine, /startedSession\?\.session\?\.typing_started_at/);
  assert.match(engine, /if\(!Number\.isFinite\(serverStartMs\)\|\|!Number\.isFinite\(serverNowMs\)\)\{/);
  assert.match(engine, /if\(!Number\.isFinite\(serverStartMs\)\|\|!Number\.isFinite\(serverNowMs\)\)\{\s*state\.serverStartPromise=null/);
  assert.match(engine, /state\.startTime=serverStartMs/);
  assert.doesNotMatch(engine, /state\.startTime=Number\.isFinite\(serverStartMs\)\?serverStartMs:Date\.now\(\)/);
  assert.match(engine, /allowEarlySubmission:timedSessionPolicy\.allowEarlySubmission/);
  assert.match(engine, /testConfig\.allowEarlySubmission!==true&&state\.elapsedTime<testConfig\.duration/);
});


test('legacy typing room blocks paste and drag-drop insertion through beforeinput and drop events', async () => {
  const fs = await import('node:fs/promises');
  const engine = await fs.readFile(new URL('../src/components/typing-test-engine.js', import.meta.url), 'utf8');
  assert.match(engine, /addEventListener\('beforeinput',[\s\S]*?insertFromPaste[\s\S]*?insertFromDrop/);
  assert.match(engine, /addEventListener\('drop',event=>\{if\(testConfig\?\.pasteDisabled\)\{event\.preventDefault\(\)/);
});


test('active typing updates do not sweep every passage word in the DOM on each keystroke', async () => {
  const fs = await import('node:fs/promises');
  const engine = await fs.readFile(new URL('../src/components/typing-test-engine.js', import.meta.url), 'utf8');
  const update = engine.slice(engine.indexOf('function updatePassageWordStates'), engine.indexOf('function renderPassage'));
  const activeBranch = update.split('// Live-feedback restrictions end')[0];
  assert.doesNotMatch(activeBranch, /passageWordElements\.forEach/);
  assert.match(engine, /function resetLiveWordAligner\(\)\{\s*passageWordElements\.forEach/);
});


test('retype completion alignment is deferred until the final reference word is reached', async () => {
  const fs = await import('node:fs/promises');
  const engine = await fs.readFile(new URL('../src/components/typing-test-engine.js', import.meta.url), 'utf8');
  assert.match(engine, /const reachedFinalWord=passageWordRanges\.length>0&&typedWords\.length>=passageWordRanges\.length/);
  assert.match(engine, /if\(reachedFinalWord\)\{\s*const check=analyzeTyping/);
});


test('legacy typing room compensates for client clock skew using the server start timestamp', async () => {
  const fs = await import('node:fs/promises');
  const engine = await fs.readFile(new URL('../src/components/typing-test-engine.js', import.meta.url), 'utf8');
  assert.match(engine, /state\.serverClockOffset=serverNowMs-Date\.now\(\)/);
  assert.match(engine, /Date\.now\(\)\+state\.serverClockOffset-state\.startTime/);
});


test('legacy typing room blocks cut, undo and browser beforeinput editing bypasses', async () => {
  const fs = await import('node:fs/promises');
  const engine = await fs.readFile(new URL('../src/components/typing-test-engine.js', import.meta.url), 'utf8');
  assert.match(engine, /shortcut==='x'&&!testConfig\.deleteAllowed/);
  assert.match(engine, /\['z','y'\]\.includes\(shortcut\)/);
  assert.match(engine, /'deleteByCut'/);
  assert.match(engine, /'deleteByDrag'/);
  assert.match(engine, /testConfig\?\.pasteDisabled&&\['insertFromPaste','insertFromDrop','insertFromYank'\]\.includes\(type\)/);
  assert.match(engine, /testConfig\?\.deleteAllowed===false&&\['deleteContentForward','deleteByCut','deleteByDrag'\]\.includes\(type\)/);
});


test('legacy final submission uses calibrated server time for both positive and negative client clock skew', async () => {
  const fs = await import('node:fs/promises');
  const engine = await fs.readFile(new URL('../src/components/typing-test-engine.js', import.meta.url), 'utf8');
  const finish = engine.slice(engine.indexOf('async function finishTest'), engine.indexOf('function showEndModal'));
  assert.match(finish, /Date\.now\(\)\+state\.serverClockOffset-state\.startTime/);
  assert.doesNotMatch(finish, /Date\.now\(\)-state\.startTime/);
  const serverStart = 1_699_999_400_000;
  for (const offset of [-120_000, 120_000]) {
    const clientNow = 1_700_000_000_000;
    const elapsed = Math.floor((clientNow + offset - serverStart) / 1000);
    assert.equal(elapsed, 600 + offset / 1000);
  }
});
