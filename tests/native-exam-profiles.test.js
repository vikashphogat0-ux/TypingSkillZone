import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  NATIVE_EXAM_PROFILES, getNativeExamProfile,
  validateNativeExamPassage, evaluateNativeExamTyping
} from '../src/native-exam-profiles.js';
import { resolveTimedSessionPolicy } from '../src/timed-session-policy.js';

const analysis = ({ referenceWords = 500, typedWords = 500, correctWords = 500, fullErrors = 0, halfErrors = 0, unattemptedWords = 0 } = {}) => ({
  wordStats: { referenceWords, typedWords, unattemptedWords },
  rows: [
    ...Array.from({ length: correctWords }, () => ({ status: 'correct' })),
    ...Array.from({ length: fullErrors }, () => ({ status: 'wrong' })),
    ...Array.from({ length: halfErrors }, () => ({ status: 'partial', errorType: 'punctuation' }))
  ]
});

test('all ready native profiles are distinct and versioned', () => {
  assert.equal(Object.keys(NATIVE_EXAM_PROFILES).length, 9);
  assert.equal(new Set(Object.values(NATIVE_EXAM_PROFILES).map(profile => profile.scoringStrategy)).size, 5);
  for (const profile of Object.values(NATIVE_EXAM_PROFILES)) {
    assert.ok(profile.code);
    assert.equal(profile.profileVersion, 1);
    assert.ok(profile.keyboardOptions.length);
    assert.ok(profile.passageFormats.length);
  }
});

test('BHU English and Hindi enforce independent passage, speed and accuracy rules', () => {
  const en = getNativeExamProfile('BHU_JUNIOR_CLERK_EN');
  const hi = getNativeExamProfile('BHU_JUNIOR_CLERK_HI');
  assert.equal(en.durationSeconds, 900);
  assert.equal(en.minimumPassageWords, 450);
  assert.equal(en.minimumNetWpm, 30);
  assert.equal(hi.minimumPassageWords, 375);
  assert.equal(hi.minimumNetWpm, 25);
  assert.equal(validateNativeExamPassage(en.code, 'word '.repeat(449), 'paragraph').includes('at least 450'), true);
  assert.equal(validateNativeExamPassage(hi.code, 'शब्द '.repeat(375), 'paragraph'), null);
  const score = evaluateNativeExamTyping({ analysis: analysis(), typedText: 'word '.repeat(500), durationSeconds: 900, profile: en });
  assert.equal(score.grossWPM, 33.33);
  assert.equal(score.netWPM, 33.33);
  assert.equal(score.accuracy, 100);
  assert.equal(score.qualified, true);
});

test('Bihar Jeevika scores 5 marks per language and applies configurable half mistakes', () => {
  const profile = getNativeExamProfile('BIHAR_JEEVIKA_OFFICE_ASSISTANT_HI');
  const score = evaluateNativeExamTyping({
    analysis: analysis({ referenceWords: 150, typedWords: 150, correctWords: 148, fullErrors: 1, halfErrors: 1 }),
    typedText: 'शब्द '.repeat(150), durationSeconds: 300, profile
  });
  assert.equal(score.maximumMarks, 5);
  assert.equal(score.weightedErrors, 1.5);
  assert.equal(score.marksObtained, 4.95);
  assert.equal(score.accuracy, 99);
  assert.equal(score.qualified, true);
});

test('BPSSC language-specific error ceilings are applied independently', () => {
  const en = getNativeExamProfile('BPSSC_STENO_ASI_EN');
  const hi = getNativeExamProfile('BPSSC_STENO_ASI_HI');
  const passing = evaluateNativeExamTyping({
    analysis: analysis({ referenceWords: 300, typedWords: 300, correctWords: 270, fullErrors: 30 }),
    typedText: 'word '.repeat(300), durationSeconds: 600, profile: en
  });
  const failing = evaluateNativeExamTyping({
    analysis: analysis({ referenceWords: 300, typedWords: 300, correctWords: 284, fullErrors: 16 }),
    typedText: 'शब्द '.repeat(300), durationSeconds: 600, profile: hi
  });
  assert.equal(passing.qualified, true);
  assert.equal(failing.qualified, false);
  assert.equal(en.maximumErrorPercentage, 10);
  assert.equal(hi.maximumErrorPercentage, 5);
  assert.equal(en.autoScrollEnabled, false);
  assert.equal(hi.errorHighlightingEnabled, false);
  assert.equal(en.minimumWpm, 30);
  assert.equal(en.errorWeightingStatus, 'full_word_errors_only_provisional');
  assert.equal(en.minimumNetWpm, null);
  assert.equal(passing.netWPM, 27);
});

test('JKSSB applies speed and accuracy gates without inventing an official marks curve', () => {
  const profile = getNativeExamProfile('JKSSB_JUNIOR_ASSISTANT_EN');
  const score = evaluateNativeExamTyping({
    analysis: analysis({ typedWords: 400, correctWords: 360, referenceWords: 400, fullErrors: 40 }),
    typedText: 'word '.repeat(400), durationSeconds: 600, profile
  });
  assert.equal(score.grossWPM, 40);
  assert.equal(score.keystrokes, 2000);
  assert.equal(score.netWPM, 36);
  assert.equal(score.accuracy, 90);
  assert.equal(score.qualified, true);
  assert.equal(profile.marksScaling, null);
  assert.equal(profile.backspaceRule, 'word');
  assert.equal(profile.arrowKeysAllowed, false);
});

test('MPSC profiles remain certificate practice only and never return exam qualification', () => {
  for (const code of ['MPSC_GROUP_C_CERT_EN', 'MPSC_GROUP_C_CERT_MR']) {
    const profile = getNativeExamProfile(code);
    const score = evaluateNativeExamTyping({
      analysis: analysis({ typedWords: 400, correctWords: 400, referenceWords: 400 }),
      typedText: 'typing '.repeat(400), durationSeconds: 600, profile
    });
    assert.equal(profile.practiceOnly, true);
    assert.equal(score.qualified, null);
  }
});

test('native exam migration is additive and contains all ready profile codes', async () => {
  const migration = await readFile(new URL('../migrations/0024_native_ready_exam_profiles.sql', import.meta.url), 'utf8');
  for (const code of Object.keys(NATIVE_EXAM_PROFILES)) assert.ok(migration.includes(code));
  assert.doesNotMatch(migration, /\b(DROP|TRUNCATE|DELETE FROM)\b/i);
});

test('BHU and Jeevika mock durations and MPSC practice-only timing are enforced server-side', () => {
  const bhu = resolveTimedSessionPolicy({ exam: { code: 'BHU_JUNIOR_CLERK_EN', duration_minutes: 15 }, attemptMode: 'mock' });
  const jeevika = resolveTimedSessionPolicy({ exam: { code: 'BIHAR_JEEVIKA_OFFICE_ASSISTANT_HI', duration_minutes: 5 }, attemptMode: 'mock' });
  const mpsc = resolveTimedSessionPolicy({ exam: { code: 'MPSC_GROUP_C_CERT_MR', duration_minutes: 10 }, attemptMode: 'exam' });
  assert.equal(bhu.durationSeconds, 300);
  assert.equal(jeevika.durationSeconds, 120);
  assert.equal(mpsc.attemptMode, 'practice');
  assert.equal(mpsc.isTimed, false);
  assert.equal(mpsc.allowEarlySubmission, true);
});

test('BHU re-test flow metadata and MPSC non-official practice defaults are explicit', () => {
  const bhu = getNativeExamProfile('BHU_JUNIOR_CLERK_HI');
  const marathi = getNativeExamProfile('MPSC_GROUP_C_CERT_MR');
  assert.deepEqual(bhu.preTestFlow.map(stage => stage.stage), ['Mock 1', 'Break', 'Mock 2', 'Actual test']);
  assert.equal(marathi.keyboardPolicy, 'simulator_default_not_official');
  assert.equal(marathi.durationPolicy, 'practice_default_not_official');
  assert.deepEqual(marathi.keyboardOptions, ['Marathi Unicode']);
});

test('native profiles are wired into the API and typing simulator', async () => {
  const api = await readFile(new URL('../src/index.js', import.meta.url), 'utf8');
  const engine = await readFile(new URL('../src/components/typing-test-engine.js', import.meta.url), 'utf8');
  const inputPolicy = await readFile(new URL('../src/practice-profile-policy.js', import.meta.url), 'utf8');
  assert.match(api, /evaluateNativeExamTyping/);
  assert.ok(api.includes('getNativeExamProfile(record)'));
  assert.ok(api.includes("nativeExamConfig?.practiceOnly ? 'practice'"));
  assert.ok(engine.includes('getNativeExamProfile(passage)'));
  assert.ok(engine.includes("backspaceRule==='word'"));
  assert.match(inputPolicy, /getNativeExamProfile/);
});

test('Bihar Jeevika applies half penalties only to spacing and presentation errors', () => {
  const profile = getNativeExamProfile('BIHAR_JEEVIKA_OFFICE_ASSISTANT_EN');
  const spellingPartial = evaluateNativeExamTyping({
    analysis: {
      wordStats: { referenceWords: 100, typedWords: 100 },
      rows: [
        ...Array.from({ length: 99 }, () => ({ status: 'correct' })),
        { status: 'partial', errorType: 'spelling' }
      ]
    },
    typedText: 'word '.repeat(100), durationSeconds: 300, profile
  });
  assert.equal(spellingPartial.fullMistakes, 1);
  assert.equal(spellingPartial.halfMistakes, 0);
  assert.equal(spellingPartial.weightedErrors, 1);
});

test('Bihar Jeevika deducts marks for unattempted passage words', () => {
  const profile = getNativeExamProfile('BIHAR_JEEVIKA_OFFICE_ASSISTANT_EN');
  const score = evaluateNativeExamTyping({
    analysis: analysis({ referenceWords: 200, typedWords: 150, correctWords: 150, unattemptedWords: 50 }),
    typedText: 'word '.repeat(150), durationSeconds: 300, profile
  });
  assert.equal(score.weightedErrors, 50);
  assert.equal(score.marksObtained, 3.75);
  assert.equal(score.accuracy, 75);
  assert.equal(score.qualified, false);
});

test('optional cycle-specific marks are configurable without activating an unverified default', () => {
  const bpssc = getNativeExamProfile('BPSSC_STENO_ASI_EN');
  const bpsscMerit = { ...bpssc, meritScoring: { formula: 'proportional_accuracy', maximumMarks: 25, minimumMarks: 10 } };
  const bpsscScore = evaluateNativeExamTyping({
    analysis: analysis({ referenceWords: 300, typedWords: 300, correctWords: 270, fullErrors: 30 }),
    typedText: 'word '.repeat(300), durationSeconds: 600, profile: bpsscMerit
  });
  const jkssb = getNativeExamProfile('JKSSB_JUNIOR_ASSISTANT_EN');
  const jkssbMarked = { ...jkssb, marksScaling: { type: 'proportional_net_wpm', referenceWpm: 75, maximumMarks: 20 } };
  const jkssbScore = evaluateNativeExamTyping({
    analysis: analysis({ referenceWords: 400, typedWords: 400, correctWords: 360, fullErrors: 40 }),
    typedText: 'word '.repeat(400), durationSeconds: 600, profile: jkssbMarked
  });
  assert.equal(bpssc.meritScoring, undefined);
  assert.equal(bpsscScore.maximumMarks, 25);
  assert.equal(bpsscScore.minimumMarks, 10);
  assert.equal(bpsscScore.marksObtained, 22.5);
  assert.equal(jkssb.marksScaling, null);
  assert.equal(jkssbScore.marksObtained, 9.6);
});
