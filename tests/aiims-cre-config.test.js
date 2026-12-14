import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  getAiimsCreProfile,
  isAiimsCreKeyboardAllowed,
  evaluateAiimsCreTyping,
  applyAiimsCreQualification
} from '../src/aiims-cre-config.js';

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
  assert.deepEqual(profile.keyboardOptions, [
    'Mangal Inscript',
    'Kruti Dev 010 (branch-permitted only)'
  ]);
  assert.equal(getAiimsCreProfile('AIIMS_CRE_LDC_UDC_JAA_SAA_HI_MANGAL').minimumKeystrokes, 2250);
  assert.equal(getAiimsCreProfile('AIIMS_CRE_LDC_UDC_JAA_SAA_HI_KRUTI').minimumNetWpm, 30);
});

test('AIIMS CRE DEO Grade A has a 2000-stroke gate and no invented WPM target', () => {
  const profile = getAiimsCreProfile('AIIMS_CRE_DEO_GRADE_A_EN');
  assert.equal(profile.minimumKeystrokes, 2000);
  assert.equal(profile.minimumNetWpm, null);
  assert.equal(profile.language, 'English');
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

test('AIIMS CRE DEO qualification uses its stroke gate without an invented speed gate', () => {
  const result = applyAiimsCreQualification({
    ...evaluateAiimsCreTyping({ typedKeystrokes: 2000, analysis: analysis(0, 0) })
  }, 'AIIMS_CRE_DEO_GRADE_A_EN');
  assert.equal(result.qualified, true);
  assert.equal(result.minimumNetWPM, null);
  assert.equal(result.requirements.netWPM, undefined);
});

test('AIIMS CRE evaluator accepts editable whole-minute durations and rejects invalid durations', () => {
  const tenMinute = evaluateAiimsCreTyping({ typedKeystrokes: 2500, analysis: analysis(0, 0), durationSeconds: 600 });
  assert.equal(tenMinute.grossWPM, 50);
  assert.throws(() => evaluateAiimsCreTyping({ typedKeystrokes: 2000, analysis: analysis(0, 0), durationSeconds: 601 }), /whole-minute duration/);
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

test('AIIMS CRE qualification accepts the exact English keystroke and net-WPM boundaries', () => {
  const exact = applyAiimsCreQualification(
    evaluateAiimsCreTyping({ typedKeystrokes: 2625, analysis: analysis(0, 0) }),
    'AIIMS_CRE_LDC_UDC_JAA_SAA_EN'
  );
  assert.equal(exact.qualified, true);
  assert.equal(exact.keystrokeGateMet, true);
  assert.equal(exact.speedGateMet, true);

  const oneStrokeShort = applyAiimsCreQualification(
    evaluateAiimsCreTyping({ typedKeystrokes: 2624, analysis: analysis(0, 0) }),
    'AIIMS_CRE_LDC_UDC_JAA_SAA_EN'
  );
  assert.equal(oneStrokeShort.qualified, false);
  assert.equal(oneStrokeShort.keystrokeGateMet, false);

  const exactSpeed = applyAiimsCreQualification(
    evaluateAiimsCreTyping({ typedKeystrokes: 2625, analysis: analysis(0, 0) }),
    'AIIMS_CRE_LDC_UDC_JAA_SAA_EN'
  );
  assert.equal(exactSpeed.netWPM, 35);
  assert.equal(exactSpeed.qualified, true);

  const belowSpeed = applyAiimsCreQualification(
    evaluateAiimsCreTyping({ typedKeystrokes: 2625, analysis: analysis(0, 1) }),
    'AIIMS_CRE_LDC_UDC_JAA_SAA_EN'
  );
  assert.equal(belowSpeed.netWPM, 34.67);
  assert.equal(belowSpeed.qualified, false);
});

test('AIIMS CRE evaluator handles half-mistake boundary penalties and zero/negative inputs safely', () => {
  const half = evaluateAiimsCreTyping({
    typedKeystrokes: 2625,
    analysis: analysis(0, 1),
    durationSeconds: 900
  });
  assert.equal(half.totalMistakes, 0.5);
  assert.equal(half.penaltyStrokes, 25);
  assert.equal(half.netWPM, Number((2600 / 75).toFixed(2)));

  const empty = evaluateAiimsCreTyping({
    typedKeystrokes: -100,
    analysis: analysis(-2, -4),
    durationSeconds: 900
  });
  assert.equal(empty.typedLength, 0);
  assert.equal(empty.totalMistakes, 0);
  assert.equal(empty.penaltyStrokes, 0);
  assert.equal(empty.grossWPM, 0);
  assert.equal(empty.netWPM, 0);
  assert.equal(empty.accuracy, 0);
});

test('AIIMS CRE Hindi Mangal and branch-permitted Kruti variants enforce exact stroke and net-WPM boundaries', () => {
  for (const code of [
    'AIIMS_CRE_LDC_UDC_JAA_SAA_HI_MANGAL',
    'AIIMS_CRE_LDC_UDC_JAA_SAA_HI_KRUTI',
    'AIIMS_CRE_LDC_UDC_JAA_SAA_HI'
  ]) {
    const exact = applyAiimsCreQualification(
      evaluateAiimsCreTyping({ typedKeystrokes: 2250, analysis: analysis(0, 0) }), code
    );
    assert.equal(exact.netWPM, 30, code + ' exact speed');
    assert.equal(exact.keystrokeGateMet, true, code + ' exact stroke gate');
    assert.equal(exact.speedGateMet, true, code + ' exact speed gate');
    assert.equal(exact.qualified, true, code + ' qualifies at both boundaries');

    const short = applyAiimsCreQualification(
      evaluateAiimsCreTyping({ typedKeystrokes: 2249, analysis: analysis(0, 0) }), code
    );
    assert.equal(short.keystrokeGateMet, false, code + ' one stroke short');
    assert.equal(short.qualified, false, code + ' one stroke short cannot qualify');

    const belowSpeed = applyAiimsCreQualification(
      evaluateAiimsCreTyping({ typedKeystrokes: 2250, analysis: analysis(0, 1) }), code
    );
    assert.equal(belowSpeed.netWPM, 29.67, code + ' below speed');
    assert.equal(belowSpeed.speedGateMet, false, code + ' below speed gate');
    assert.equal(belowSpeed.qualified, false, code + ' below speed cannot qualify');
  }
});

test('AIIMS CRE Hindi variant metadata keeps Mangal and Kruti keyboard eligibility distinct', () => {
  const mangal = getAiimsCreProfile('AIIMS_CRE_LDC_UDC_JAA_SAA_HI_MANGAL');
  const kruti = getAiimsCreProfile('AIIMS_CRE_LDC_UDC_JAA_SAA_HI_KRUTI');
  assert.deepEqual(mangal.keyboardOptions, ['Mangal Inscript']);
  assert.deepEqual(kruti.keyboardOptions, ['Kruti Dev 010 (branch-permitted only)']);
  assert.equal(mangal.minimumKeystrokes, 2250);
  assert.equal(kruti.minimumKeystrokes, 2250);
  assert.equal(mangal.minimumNetWpm, 30);
  assert.equal(kruti.minimumNetWpm, 30);
});

test('AIIMS CRE keyboard eligibility permits only the configured language/profile layout', () => {
  const mangal = getAiimsCreProfile('AIIMS_CRE_LDC_UDC_JAA_SAA_HI_MANGAL');
  const kruti = getAiimsCreProfile('AIIMS_CRE_LDC_UDC_JAA_SAA_HI_KRUTI');
  const genericHindi = getAiimsCreProfile('AIIMS_CRE_LDC_UDC_JAA_SAA_HI');
  const english = getAiimsCreProfile('AIIMS_CRE_LDC_UDC_JAA_SAA_EN');

  assert.equal(isAiimsCreKeyboardAllowed(mangal, 'Mangal Inscript'), true);
  assert.equal(isAiimsCreKeyboardAllowed(mangal, 'Kruti Dev 010'), false);
  assert.equal(isAiimsCreKeyboardAllowed(mangal, ''), false);
  assert.equal(isAiimsCreKeyboardAllowed(kruti, 'Kruti Dev 010'), true);
  assert.equal(isAiimsCreKeyboardAllowed(kruti, 'Mangal Inscript'), false);
  assert.equal(isAiimsCreKeyboardAllowed(genericHindi, 'Kruti Dev 010'), true);
  assert.equal(isAiimsCreKeyboardAllowed(english, ''), true);
});