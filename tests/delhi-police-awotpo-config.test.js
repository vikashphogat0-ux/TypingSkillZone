import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeTyping } from '../src/typing-evaluator.js';
import {
  DELHI_POLICE_AWOTPO_PROFILE,
  getDelhiPoliceAwotpoProfile,
  validateDelhiPoliceAwotpoPassage,
  evaluateDelhiPoliceAwotpoTyping
} from '../src/delhi-police-awotpo-config.js';
import { getPracticeInputPolicy, getEvaluationPresentation } from '../src/practice-profile-policy.js';
import { resolveTimedSessionPolicy } from '../src/timed-session-policy.js';

function passage(words = 200) {
  return Array.from({length: words}, (_, i) => 'word' + i).join(' ');
}

function analysis({errors = 0} = {}) {
  return {
    summary: { wordErrorCount: errors, fullMistakes: errors, halfMistakes: 0, totalMistakes: errors },
    wordStats: { referenceWords: 200, typedWords: 200, unattemptedWords: 0, exactWords: 200 - errors },
    rows: []
  };
}

test('Delhi Police AWO/TPO 2025 profile uses the official English word-processing scope', () => {
  const profile = getDelhiPoliceAwotpoProfile('DELHI_POLICE_HC_AWOTPO_2025_EN');
  assert.equal(profile.durationSeconds, 900);
  assert.equal(profile.minimumKeystrokes, 1000);
  assert.equal(profile.qualificationOnly, true);
  assert.equal(profile.language, 'English');
  assert.equal(profile.sourceStatus, 'official_ssc_dphct_2025_notice_verified_paragraph_9');
  assert.equal(profile.minimumKeystrokes,1000);
  assert.equal(profile.minimumPassageWords,undefined);
  assert.equal(profile.maximumErrorsExclusive,undefined);
  assert.equal(getDelhiPoliceAwotpoProfile('DELHI_POLICE_HCM_EN'), null);
});

test('AWO/TPO passage validation does not invent an official word-count limit', () => {
  assert.equal(validateDelhiPoliceAwotpoPassage(DELHI_POLICE_AWOTPO_PROFILE.code, passage(200)), null);
  assert.equal(validateDelhiPoliceAwotpoPassage(DELHI_POLICE_AWOTPO_PROFILE.code, passage(199)), null);
  assert.equal(validateDelhiPoliceAwotpoPassage(DELHI_POLICE_AWOTPO_PROFILE.code, passage(201)), null);
  assert.match(validateDelhiPoliceAwotpoPassage(DELHI_POLICE_AWOTPO_PROFILE.code, ''), /non-empty/);
  assert.match(validateDelhiPoliceAwotpoPassage(DELHI_POLICE_AWOTPO_PROFILE.code, 'हिन्दी passage'), /English-only/);
});

test('AWO/TPO qualification uses the official 1,000-key threshold without an invented error cutoff', () => {
  const exactMinimum = evaluateDelhiPoliceAwotpoTyping({
    analysis: analysis({errors: 24}),
    typedText: 'x'.repeat(1000),
    durationSeconds: 900
  });
  assert.equal(exactMinimum.qualified, true);
  assert.equal(exactMinimum.minimumKeystrokesMet, true);
  assert.equal(exactMinimum.errorGateMet, null);
  assert.match(exactMinimum.errorPolicyStatus,/No separate error ceiling/);
  assert.match(exactMinimum.accuracyStatus,/Diagnostic only/);
  const tooManyErrors = evaluateDelhiPoliceAwotpoTyping({
    analysis: analysis({errors: 25}),
    typedText: 'x'.repeat(1000),
    durationSeconds: 900
  });
  assert.equal(tooManyErrors.qualified, true);
  assert.equal(tooManyErrors.errorGateMet, null);
  const tooFewKeys = evaluateDelhiPoliceAwotpoTyping({
    analysis: analysis({errors: 0}),
    typedText: 'x'.repeat(999),
    durationSeconds: 900
  });
  assert.equal(tooFewKeys.qualified, false);
  assert.equal(tooFewKeys.minimumKeystrokesMet, false);
});

test('AWO/TPO uses a simulator-default display mode and the official 15-minute duration', () => {
  const exam = {code:DELHI_POLICE_AWOTPO_PROFILE.code};
  assert.deepEqual(getPracticeInputPolicy(exam), {
    examMode:'screen-to-screen', allowedModes:['screen-to-screen'], userMayChoose:false
  });
  const timed = resolveTimedSessionPolicy({exam, attemptMode:'exam'});
  assert.equal(timed.isTimed, true);
  assert.equal(timed.durationSeconds, 900);
  const rows = getEvaluationPresentation(exam);
  assert.ok(rows.some(([label,value]) => label === 'Required entry' && value.includes('1,000')));
  assert.ok(rows.some(([label,value]) => label === 'Error ceiling' && value.includes('No separate error ceiling')));
  assert.ok(rows.some(([label,value]) => label === 'Input restrictions' && value.includes('not specified')));
});

test('AWO/TPO source and simulator boundaries are explicit', () => {
  assert.equal(DELHI_POLICE_AWOTPO_PROFILE.retypePolicyStatus.includes('Not specified'), true);
  assert.equal(DELHI_POLICE_AWOTPO_PROFILE.inputRestrictionsStatus.includes('not specified'), true);
  assert.equal(DELHI_POLICE_AWOTPO_PROFILE.sourceUrl, 'https://ssc.gov.in/api/attachment/uploads/masterData/NoticeBoards/Notice_of_DPHCT_2025.pdf');
});

test('AWO/TPO D1 seed stores its cycle, source and qualifying-only policy', async () => {
  const { readFile } = await import('node:fs/promises');
  const migration = await readFile(new URL('../migrations/0024_native_ready_exam_profiles.sql', import.meta.url), 'utf8');
  assert.match(migration, /DELHI_POLICE_HC_AWOTPO_2025_EN/);
  assert.match(migration, /minimum_key_depressions/);
  assert.match(migration, /error_policy_status/);
  assert.match(migration, /official_ssc_dphct_2025_notice_verified_paragraph_9/);
  assert.doesNotMatch(migration, /exact_passage_words|maximum_errors_exclusive/);
  assert.match(migration, /Notice_of_DPHCT_2025\.pdf/);
  assert.match(migration, /"qualification":"qualifying_only"/);
});

test('AWO/TPO is wired into the client typing engine and server-authoritative saved results', async () => {
  const { readFile } = await import('node:fs/promises');
  const api = await readFile(new URL('../src/index.js', import.meta.url), 'utf8');
  const engine = await readFile(new URL('../src/components/typing-test-engine.js', import.meta.url), 'utf8');
  assert.match(api, /getDelhiPoliceAwotpoProfile/);
  assert.match(api, /evaluateDelhiPoliceAwotpoTyping/);
  assert.match(engine, /getDelhiPoliceAwotpoProfile/);
  assert.match(engine, /evaluateDelhiPoliceAwotpoTyping/);
  assert.match(engine, /No official error cutoff; errors are diagnostic only/);
});
