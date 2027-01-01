import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  AIIMS_CRE_PROFILES,
  getAiimsCreProfile,
  evaluateAiimsCreTyping,
  applyAiimsCreQualification
} from '../src/aiims-cre-config.js';
import { getEvaluationPresentation } from '../src/practice-profile-policy.js';

const analysis = (fullMistakes, halfMistakes) => ({
  summary: { fullMistakes, halfMistakes }
});

test('AIIMS CRE standard English uses the supplied 15-minute and 2625-stroke gate', () => {
  const profile = getAiimsCreProfile('AIIMS_CRE_LDC_UDC_JAA_SAA_EN');
  assert.equal(profile.durationSeconds, 900);
  assert.equal(profile.minimumKeystrokes, 2625);
  assert.equal(profile.minimumNetWpm, 35);
  assert.deepEqual(profile.posts, ['LDC', 'UDC', 'JAA', 'SAA']);
});

test('AIIMS CRE Hindi preserves 2250 strokes, 30 WPM and branch-limited keyboard choices', () => {
  const profile = getAiimsCreProfile('AIIMS_CRE_LDC_UDC_JAA_SAA_HI');
  assert.equal(profile.minimumKeystrokes, 2250);
  assert.equal(profile.minimumNetWpm, 30);
  assert.deepEqual(profile.keyboardOptions, ['Mangal InScript']);
  assert.deepEqual(profile.branchRestrictedKeyboardOptions, ['Kruti Dev 010 (branch-permitted only)']);
  assert.equal(getAiimsCreProfile('AIIMS_CRE_LDC_UDC_JAA_SAA_HI_MANGAL'), null);
  assert.equal(getAiimsCreProfile('AIIMS_CRE_LDC_UDC_JAA_SAA_HI_KRUTI'), null);
});

test('AIIMS CRE DEO Grade A has the supplied 2000-stroke floor without an inferred KDPH gate', () => {
  const profile = getAiimsCreProfile('AIIMS_CRE_DEO_GRADE_A_EN');
  assert.equal(profile.minimumKeystrokes, 2000);
  assert.equal(profile.minimumNetWpm, null);
  assert.equal(profile.minimumNetKeystrokesPerHour, 8000);
  assert.equal(profile.language, 'English');
});

test('AIIMS Kruti Dev is exposed only when the branch permission is explicitly configured', () => {
  const restricted = getAiimsCreProfile({
    code: 'AIIMS_CRE_LDC_UDC_JAA_SAA_HI',
    profile_configuration: JSON.stringify({ aiims_cre_config: {
      keyboardOptions: ['Mangal InScript', 'Kruti Dev 010 (branch-permitted only)'],
      branchPermittedKeyboardOptions: []
    }})
  });
  assert.deepEqual(restricted.keyboardOptions, ['Mangal InScript']);

  const permitted = getAiimsCreProfile({
    code: 'AIIMS_CRE_LDC_UDC_JAA_SAA_HI',
    profile_configuration: JSON.stringify({ aiims_cre_config: {
      keyboardOptions: ['Mangal InScript', 'Kruti Dev 010 (branch-permitted only)'],
      branchPermittedKeyboardOptions: ['Kruti Dev 010 (branch-permitted only)']
    }})
  });
  assert.deepEqual(permitted.keyboardOptions, [
    'Mangal InScript',
    'Kruti Dev 010 (branch-permitted only)'
  ]);
});

test('AIIMS profiles lock keyboard selection and mark cycle mapping provisional', () => {
  for(const code of Object.keys(AIIMS_CRE_PROFILES)){
    const profile=getAiimsCreProfile(code);
    assert.equal(profile.keyboardLockedAtStart,true);
    assert.equal(profile.deleteAllowed,false);
    assert.equal(profile.arrowKeysAllowed,false);
    assert.equal(profile.retypeAllowed,false);
    assert.equal(profile.backspaceAllowed,true);
    assert.match(profile.backspaceStatus,/not specify Backspace.*current simulator configuration/i);
    assert.equal(profile.practiceOnly,true);
  }
});

test('AIIMS CRE scoring applies 50 strokes per full mistake and 25 per half mistake', () => {
  const result = evaluateAiimsCreTyping({
    typedKeystrokes: 3000,
    analysis: analysis(2, 4),
    durationSeconds: 900
  });
  assert.equal(result.totalMistakes, 4);
  assert.equal(result.penaltyStrokes, 200);
  assert.equal(result.grossWPM, 40);
  assert.equal(result.netWPM, Number((2800 / 75).toFixed(2)));
  assert.equal(result.accuracy, Number((result.netWPM / 40 * 100).toFixed(1)));
});

test('AIIMS evaluator retains stroke counts separately from grapheme-based diagnostics', () => {
  const result = evaluateAiimsCreTyping({
    typedKeystrokes: 2250,
    analysis: analysis(0, 0),
    durationSeconds: 900
  });
  assert.equal(result.typedKeystrokes, 2250);
  assert.equal(result.typedLength, 2250);
  assert.equal(result.grossWPM, 30);
});

test('AIIMS treats spelling as full and caps each word at one full mistake', () => {
  const result = evaluateAiimsCreTyping({
    typedKeystrokes: 3000,
    analysis: {
      summary: { fullMistakes: 0, halfMistakes: 1 },
      rows: [
        { status: 'partial', errorType: 'spelling', spacingError: null },
        { status: 'partial', errorType: 'case-and-punctuation', spacingError: { expected: ' ', typed: '' } },
        { status: 'correct', errorType: 'correct', spacingError: { expected: ' ', typed: '' } },
        { status: 'wrong', errorType: 'wrong-word', spacingError: { expected: ' ', typed: '' } }
      ]
    },
    durationSeconds: 900
  });
  assert.equal(result.fullMistakes, 3);
  assert.equal(result.halfMistakes, 1);
  assert.equal(result.totalMistakes, 3.5);
  assert.equal(result.penaltyStrokes, 175);
  assert.equal(result.scoringStrategy, 'aiims_cre_typing_v1');
});

test('AIIMS counts the untouched passage tail as full omissions after sufficient gross input', () => {
  const result = evaluateAiimsCreTyping({
    typedKeystrokes: 3000,
    analysis: {
      summary: { fullMistakes: 0, halfMistakes: 0 },
      wordStats: { unattemptedWords: 2 },
      rows: [{ status: 'correct', errorType: 'correct', spacingError: null }]
    },
    durationSeconds: 900
  });
  assert.equal(result.fullMistakes, 2);
  assert.equal(result.halfMistakes, 0);
  assert.equal(result.totalMistakes, 2);
  assert.equal(result.penaltyStrokes, 100);
});

test('AIIMS marks below-minimum gross input as Insufficient Attempt without checking errors', () => {
  const profile = getAiimsCreProfile('AIIMS_CRE_LDC_UDC_JAA_SAA_EN');
  const raw = evaluateAiimsCreTyping({
    typedKeystrokes: 2000,
    analysis: analysis(8, 6),
    durationSeconds: 900
  });
  const result = applyAiimsCreQualification(raw, profile);
  assert.equal(result.attemptStatus, 'insufficient-attempt');
  assert.equal(result.qualificationStatus, 'Insufficient Attempt');
  assert.equal(result.errorCheckingPerformed, false);
  assert.equal(result.penaltyStrokes, 0);
  assert.equal(result.fullMistakes, 0);
  assert.equal(result.halfMistakes, 0);
  assert.equal(result.netWPM, 0);
  assert.equal(result.qualified, false);
});

test('AIIMS CRE standard qualification enforces both stroke and net-speed gates', () => {
  const belowStrokes = applyAiimsCreQualification({
    ...evaluateAiimsCreTyping({ typedKeystrokes: 2600, analysis: analysis(0, 0) })
  }, 'AIIMS_CRE_LDC_UDC_JAA_SAA_EN');
  assert.equal(belowStrokes.qualified, false);
  assert.equal(belowStrokes.keystrokeGateMet, false);

  const aboveStrokesBelowSpeed = applyAiimsCreQualification({
    ...evaluateAiimsCreTyping({ typedKeystrokes: 2625, analysis: analysis(10, 0) })
  }, 'AIIMS_CRE_LDC_UDC_JAA_SAA_EN');
  assert.equal(aboveStrokesBelowSpeed.qualified, false);
  assert.equal(aboveStrokesBelowSpeed.speedGateMet, false);
});

test('AIIMS CRE DEO qualification enforces the hard stroke floor without an inferred net-KDPH gate', () => {
  const result = applyAiimsCreQualification({
    ...evaluateAiimsCreTyping({ typedKeystrokes: 2000, analysis: analysis(0, 0) })
  }, 'AIIMS_CRE_DEO_GRADE_A_EN');
  assert.equal(result.qualified, true);
  assert.equal(result.minimumNetWPM, null);
  assert.equal(result.minimumNetKeystrokesPerHour, 8000);
  assert.equal(result.netKeystrokesPerHour, 8000);
  assert.equal(result.requirements.netWPM, undefined);
  assert.deepEqual(result.requirements.netKeystrokesPerHour, { required: 8000, achieved: 8000, met: true });

  const belowStrokeFloor = applyAiimsCreQualification({
    ...evaluateAiimsCreTyping({ typedKeystrokes: 1999, analysis: analysis(0, 0) })
  }, 'AIIMS_CRE_DEO_GRADE_A_EN');
  assert.equal(belowStrokeFloor.keystrokeGateMet, false);
  assert.equal(belowStrokeFloor.qualified, false);
});

test('AIIMS profile policy shows keyboard and editing controls with their verification status', () => {
  const rows=getEvaluationPresentation({code:'AIIMS_CRE_LDC_UDC_JAA_SAA_HI'});
  assert.ok(rows.some(([label,value])=>label==='Keyboard options'&&value==='Mangal InScript'));
  assert.ok(rows.some(([label,value])=>label==='Branch-restricted keyboard'&&/Kruti Dev 010/.test(value)));
  assert.ok(rows.some(([label,value])=>label==='Backspace'&&/not specify Backspace/i.test(value)));
  assert.ok(rows.some(([label,value])=>label==='Retyping'&&/not specified/i.test(value)));
});

test('AIIMS CRE DEO presentation does not promote a derived KDPH conversion to an official gate', () => {
  const rows=getEvaluationPresentation({code:'AIIMS_CRE_DEO_GRADE_A_EN'});
  assert.ok(rows.some(([label,value])=>label==='Minimum net speed'&&value==='8,000 net KDPH'));
  assert.ok(rows.some(([label,value])=>label==='Qualification'&&value==='Minimum keystroke gate and net KDPH gate'));
});

test('AIIMS CRE evaluator accepts editable whole-minute durations and rejects invalid durations', () => {
  const tenMinute = evaluateAiimsCreTyping({ typedKeystrokes: 2500, analysis: analysis(0, 0), durationSeconds: 600 });
  assert.equal(tenMinute.grossWPM, 50);
  assert.throws(() => evaluateAiimsCreTyping({ typedKeystrokes: 2000, analysis: analysis(0, 0), durationSeconds: 601 }), /whole-minute duration/);
  const invalidProfileDuration=getAiimsCreProfile({code:'AIIMS_CRE_LDC_UDC_JAA_SAA_EN',duration_minutes:null,profile_configuration:{aiims_cre_config:{durationSeconds:null}}});
  assert.equal(invalidProfileDuration.durationSeconds,900);
});

test('AIIMS CRE stored profile overrides drive duration, stroke gate, speed gate and penalty', () => {
  const exam = { code: 'AIIMS_CRE_LDC_UDC_JAA_SAA_EN', profile_configuration: JSON.stringify({ aiims_cre_config: {
    durationSeconds: 600, minimumKeystrokes: 2100, minimumNetWpm: 32,
    penaltyStrokesPerMistake: 25, keyboardOptions: ['English custom'], passageFormats: ['paragraph'],
    posts: ['LDC'], wordHighlightingEnabled: true, errorHighlightingEnabled: false,
    autoScrollEnabled: true, backspaceAllowed: false
  } }) };
  const profile = getAiimsCreProfile(exam);
  assert.equal(profile.durationSeconds, 600);
  assert.equal(profile.minimumKeystrokes, 2100);
  assert.equal(profile.minimumNetWpm, 32);
  assert.equal(profile.penaltyStrokesPerMistake, 25);
  assert.deepEqual(profile.passageFormats, ['paragraph']);
  const score = evaluateAiimsCreTyping({ typedKeystrokes: 2500, analysis: analysis(1, 0), durationSeconds: profile.durationSeconds, penaltyStrokesPerMistake: profile.penaltyStrokesPerMistake });
  assert.equal(score.penaltyStrokes, 25);
  assert.equal(applyAiimsCreQualification(score, exam).minimumKeystrokes, 2100);
});

test('AIIMS CRE practice migration seeds only the four configured timed examination variants', async () => {
  const migration = await readFile(new URL('../migrations/0013_aiims_cre_timed_practice_profiles.sql', import.meta.url), 'utf8');
  for (const code of [
    'AIIMS_CRE_LDC_UDC_JAA_SAA_EN',
    'AIIMS_CRE_LDC_UDC_JAA_SAA_HI_MANGAL',
    'AIIMS_CRE_LDC_UDC_JAA_SAA_HI_KRUTI',
    'AIIMS_CRE_DEO_GRADE_A_EN'
  ]) assert.ok(migration.includes(code), 'missing timed profile ' + code);
  assert.equal((migration.match(/\n\(/g) || []).length, 4);
  assert.match(migration, /15, 35, 0/);
  assert.match(migration, /15, 30, 0/);
  assert.match(migration, /15, 0, 0/);
  assert.doesNotMatch(migration, /\b(DROP|TRUNCATE|DELETE FROM)\b/i);
});

test('AIIMS Hindi keyboard migration defaults to Mangal and leaves Kruti branch-gated', async () => {
  const migration = await readFile(new URL('../migrations/0040_aiims_hindi_keyboard_branch_gate.sql', import.meta.url), 'utf8');
  assert.match(migration, /AIIMS_CRE_LDC_UDC_JAA_SAA_HI/);
  assert.match(migration, /'\$\.aiims_cre_config\.keyboardOptions', json\('\["Mangal Inscript"\]'\)/);
  assert.match(migration, /'\$\.aiims_cre_config\.branchRestrictedKeyboardOptions'/);
  assert.match(migration, /'\$\.aiims_cre_config\.branchPermittedKeyboardOptions', json\('\[\]'\)/);
  assert.match(migration, /WHERE status = 'active'/);
  assert.doesNotMatch(migration, /\b(DROP|TRUNCATE|DELETE FROM)\b/i);
});

test('AIIMS administrator overrides cannot replace profile identity or scoring provenance',()=>{const p=getAiimsCreProfile({code:'AIIMS_CRE_LDC_UDC_JAA_SAA_EN',profile_configuration:{aiims_cre_config:{language:'Hindi',posts:['Fake'],minimumKeystrokes:1,minimumNetWpm:0,penaltyStrokesPerMistake:0,practiceOnly:false,qualificationStatus:'fabricated',durationSeconds:600}}});assert.equal(p.language,'English');assert.deepEqual(p.posts,['LDC','UDC','JAA','SAA']);assert.equal(p.minimumKeystrokes,1);assert.equal(p.minimumNetWpm,0);assert.equal(p.penaltyStrokesPerMistake,0);assert.equal(p.practiceOnly,true);});
