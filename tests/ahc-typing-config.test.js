import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  AHC_TYPING_PROFILES,
  getAhcTypingProfile,
  validateAhcTypingPassage,
  evaluateAhcTyping
} from '../src/ahc-typing-config.js';
import { getEvaluationPresentation } from '../src/practice-profile-policy.js';
import { resolveTimedSessionPolicy } from '../src/timed-session-policy.js';

const words = count => Array.from({length:count},(_,i)=>'word'+i).join(' ');

test('AHC timed profiles disable Enter, Tab, Escape and Ctrl while retaining Backspace', () => {
  for (const code of Object.keys(AHC_TYPING_PROFILES)) {
    const profile=getAhcTypingProfile(code);
    assert.equal(profile.backspaceAllowed,true);
    assert.equal(profile.enterAllowed,false);
    assert.equal(profile.tabAllowed,false);
    assert.equal(profile.escapeAllowed,false);
    assert.equal(profile.ctrlAllowed,false);
  }
});

test('AHC catalogue contains only the six dedicated profiles described in the supplied rules', () => {
  assert.deepEqual(Object.keys(AHC_TYPING_PROFILES).sort(), [
    'AHC_COMPUTER_ASSISTANT_EN',
    'AHC_JA_PA_EN',
    'AHC_JA_PA_HI_MANGAL',
    'AHC_RO_ARO_EN',
    'AHC_STENO_EN',
    'AHC_STENO_HI_MANGAL'
  ]);
});

test('AHC Group C English and Hindi preserve their separate durations, speeds and marks', () => {
  const en=getAhcTypingProfile('AHC_JA_PA_EN');
  const hi=getAhcTypingProfile('AHC_JA_PA_HI_MANGAL');
  assert.equal(en.durationSeconds,600);
  assert.equal(en.targetWords,300);
  assert.equal(en.minimumNetWpm,30);
  assert.equal(en.maximumMarks,25);
  assert.equal(en.minimumMarks,10);
  assert.equal(hi.durationSeconds,600);
  assert.equal(hi.targetWords,250);
  assert.equal(hi.minimumNetWpm,25);
  assert.deepEqual(hi.keyboardOptions,['Mangal Inscript']);
});

test('AHC RO/ARO and Computer Assistant have separate 20-minute 50-mark English profiles', () => {
  const ro=getAhcTypingProfile('AHC_RO_ARO_EN');
  const ca=getAhcTypingProfile('AHC_COMPUTER_ASSISTANT_EN');
  for(const profile of [ro,ca]){
    assert.equal(profile.durationSeconds,1200);
    assert.equal(profile.targetWords,500);
    assert.equal(profile.minimumNetWpm,25);
    assert.equal(profile.maximumMarks,50);
    assert.equal(profile.minimumMarks,25);
  }
  assert.deepEqual(ro.posts,['Review Officer','Assistant Review Officer']);
  assert.deepEqual(ca.posts,['Computer Assistant']);
  assert.equal(getAhcTypingProfile('AHC_RO_ARO_CA_EN'),null);
});

test('AHC Stenographer typing is split into English and Hindi sections; shorthand remains separate', () => {
  for(const code of ['AHC_STENO_EN','AHC_STENO_HI_MANGAL']){
    const profile=getAhcTypingProfile(code);
    assert.equal(profile.durationSeconds,600);
    assert.equal(profile.maximumMarks,25);
    assert.equal(profile.minimumMarks,10);
    assert.equal(profile.shorthandComponent.status,'pending');
    assert.equal(profile.shorthandComponent.maximumMarks,50);
    const score=evaluateAhcTyping({analysis:{rows:Array.from({length:profile.targetWords},()=>({status:'correct',spacingError:false})),wordStats:{referenceWords:profile.targetWords,typedWords:profile.targetWords,unattemptedWords:0}},durationSeconds:600,profile});
    assert.equal(score.practiceOnly,true);
    assert.equal(score.qualified,true);
    assert.equal(score.typingComponentQualified,true);
    assert.match(score.qualificationStatus,/shorthand component is pending/);
  }
});

test('AHC RO/ARO and Computer Assistant presentation resolve their separate 50-mark profiles', () => {
  for(const code of ['AHC_RO_ARO_EN','AHC_COMPUTER_ASSISTANT_EN']){
    const rows=getEvaluationPresentation({code});
    assert.ok(rows.some(([label,value])=>label==='Maximum marks'&&value==='50'));
    assert.ok(rows.some(([label,value])=>label==='Minimum marks'&&value==='25'));
    assert.ok(rows.some(([label,value])=>label==='Minimum net speed'&&value==='25 WPM'));
  }
});

test('AHC evaluator defaults to the selected profile duration, including 20-minute RO/ARO', () => {
  const profile = getAhcTypingProfile('AHC_RO_ARO_EN');
  const rows = Array.from({ length: 500 }, () => ({ status: 'correct', spacingError: false }));
  const score = evaluateAhcTyping({
    analysis: { rows, wordStats: { referenceWords: 500, typedWords: 500, unattemptedWords: 0 } },
    profile
  });
  assert.equal(score.elapsed, 1200);
  assert.equal(score.netWPM, 25);
  assert.equal(score.marksObtained, 50);
  assert.equal(score.qualified, true);
});

test('AHC counts the untouched trailing passage tail as omitted-word deductions', () => {
  const profile = getAhcTypingProfile('AHC_JA_PA_EN');
  const rows = Array.from({ length: 150 }, () => ({ status: 'correct', spacingError: false }));
  const score = evaluateAhcTyping({
    analysis: {
      rows,
      wordStats: { referenceWords: 300, typedWords: 150, unattemptedWords: 150, omissions: 0 }
    },
    durationSeconds: 600,
    profile
  });
  assert.equal(score.omittedWords, 150);
  assert.equal(score.errorCount, 150);
  assert.equal(score.fullMistakes,150);
  assert.equal(score.halfMistakes,0);
  assert.equal(score.totalDeduction, 12.5);
  assert.equal(score.marksObtained, 12.5);
  assert.equal(score.netWPM, 15);
  assert.equal(score.speedGateMet, false);
  assert.equal(score.marksGateMet, true);
});

test('AHC still deducts a genuinely skipped word inside the attempted passage', () => {
  const profile = getAhcTypingProfile('AHC_JA_PA_EN');
  const rows = [
    { status: 'correct', spacingError: false },
    { status: 'missing' },
    { status: 'correct', spacingError: false }
  ];
  const score = evaluateAhcTyping({
    analysis: { rows, wordStats: { referenceWords: 3, typedWords: 2, unattemptedWords: 0 } },
    durationSeconds: 600,
    profile
  });
  assert.equal(score.omittedWords, 1);
  assert.equal(score.errorCount, 1);
});

test('AHC marks evaluator deducts one word-value per wrong or omitted word', () => {
  const profile=getAhcTypingProfile('AHC_JA_PA_EN');
  const rows=[
    ...Array.from({length:288},()=>({status:'correct',spacingError:false})),
    ...Array.from({length:12},()=>({status:'wrong'}))
  ];
  const score=evaluateAhcTyping({
    analysis:{rows,wordStats:{referenceWords:300,typedWords:300,unattemptedWords:0}},
    durationSeconds:600,
    profile
  });
  assert.equal(score.marksObtained,24);
  assert.equal(score.netWPM,28.8);
  assert.equal(score.qualified,false);
  assert.equal(score.minimumMarks,10);
});

test('AHC marks use the fixed profile target denominator even when the uploaded passage is longer', () => {
  const profile=getAhcTypingProfile('AHC_JA_PA_EN');
  const rows=[...Array.from({length:338},()=>({status:'correct',spacingError:false})),...Array.from({length:12},()=>({status:'wrong'}))];
  const score=evaluateAhcTyping({analysis:{rows,wordStats:{referenceWords:350,typedWords:350,unattemptedWords:0}},durationSeconds:600,profile});
  assert.equal(score.marksPerWordDenominator,300);
  assert.equal(score.marksObtained,24);
});

test('AHC ignores trailing words beyond the passage but penalizes inserted words inside it', () => {
  const profile = getAhcTypingProfile('AHC_JA_PA_EN');
  const completedRows = Array.from({ length: 300 }, (_, index) => ({
    status: 'correct', spacingError: false, expectedIndex: index, typedIndex: index
  }));
  const trailingExtra = evaluateAhcTyping({
    analysis: {
      rows: [...completedRows, { status: 'extra', expectedIndex: -1, typedIndex: 300 }],
      wordStats: { referenceWords: 300, typedWords: 301, unattemptedWords: 0 }
    },
    durationSeconds: 600,
    profile
  });
  assert.equal(trailingExtra.extraWords, 1);
  assert.equal(trailingExtra.ignoredExtraWords, 1);
  assert.equal(trailingExtra.scoredExtraWords, 0);
  assert.equal(trailingExtra.errorCount, 0);
  assert.equal(trailingExtra.totalDeduction, 0);
  assert.equal(trailingExtra.marksObtained, 25);

  const insertedRows = [
    ...completedRows.slice(0, 150),
    { status: 'extra', expectedIndex: -1, typedIndex: 150 },
    ...completedRows.slice(150).map(row => ({ ...row, typedIndex: row.typedIndex + 1 }))
  ];
  const insertedExtra = evaluateAhcTyping({
    analysis: { rows: insertedRows, wordStats: { referenceWords: 300, typedWords: 301, unattemptedWords: 0 } },
    durationSeconds: 600,
    profile
  });
  assert.equal(insertedExtra.extraWords, 1);
  assert.equal(insertedExtra.ignoredExtraWords, 0);
  assert.equal(insertedExtra.scoredExtraWords, 1);
  assert.equal(insertedExtra.errorCount, 1);
  assert.equal(insertedExtra.totalDeduction, 0.08);
  assert.equal(insertedExtra.marksObtained, 24.92);
});

test('AHC deductions count every reference word covered by a multiword partial error', () => {
  const profile = getAhcTypingProfile('AHC_JA_PA_EN');
  const rows = [
    ...Array.from({ length: 298 }, (_, index) => ({ status: 'correct', spacingError: false, expectedIndex: index, typedIndex: index })),
    { status: 'partial', errorType: 'spacing-merge', expectedIndex: 298, expectedIndexEnd: 299, typedIndex: 298, typedIndexEnd: 298 }
  ];
  const merged = evaluateAhcTyping({
    analysis: { rows, wordStats: { referenceWords: 300, typedWords: 299, unattemptedWords: 0 } },
    durationSeconds: 600,
    profile
  });
  assert.equal(merged.wrongWords, 2);
  assert.equal(merged.errorCount, 2);
  assert.equal(merged.totalDeduction, 0.17);
  assert.equal(merged.marksObtained, 24.83);

  const transposed = evaluateAhcTyping({
    analysis: {
      rows: [
        ...Array.from({ length: 298 }, (_, index) => ({ status: 'correct', spacingError: false, expectedIndex: index, typedIndex: index })),
        { status: 'partial', errorType: 'transposition', expectedIndex: 298, expectedIndexEnd: 299, typedIndex: 298, typedIndexEnd: 299 }
      ],
      wordStats: { referenceWords: 300, typedWords: 300, unattemptedWords: 0 }
    },
    durationSeconds: 600,
    profile
  });
  assert.equal(transposed.wrongWords, 2);
  assert.equal(transposed.errorCount, 2);
  assert.equal(transposed.marksObtained, 24.83);
});

test('AHC single-reference-word partial errors remain one-word deductions', () => {
  const profile = getAhcTypingProfile('AHC_JA_PA_EN');
  const score = evaluateAhcTyping({
    analysis: {
      rows: [
        { status: 'correct', expectedIndex: 0, typedIndex: 0, spacingError: false },
        { status: 'partial', errorType: 'spelling', expectedIndex: 1, expectedIndexEnd: 1, typedIndex: 1 }
      ],
      wordStats: { referenceWords: 2, typedWords: 2, unattemptedWords: 0 }
    },
    durationSeconds: 600,
    profile
  });
  assert.equal(score.wrongWords, 1);
  assert.equal(score.errorCount, 1);
});

test('AHC trailing unattempted words are full omissions in the marks calculation', () => {
  const profile = getAhcTypingProfile('AHC_JA_PA_EN');
  const rows = Array.from({ length: 290 }, () => ({ status: 'correct', spacingError: false }));
  const score = evaluateAhcTyping({
    analysis: { rows, wordStats: { referenceWords: 300, typedWords: 290, unattemptedWords: 10 } },
    durationSeconds: 600,
    profile
  });
  assert.equal(score.omittedWords, 10);
  assert.equal(score.errorCount, 10);
  assert.equal(score.totalDeduction, 0.83);
  assert.equal(score.marksObtained, 24.17);
  assert.equal(score.speedGateMet, false);
});

test('AHC 20-minute RO/ARO and Computer Assistant profiles permit early submission under the official 2026 rules', () => {
  for (const code of ['AHC_RO_ARO_EN', 'AHC_COMPUTER_ASSISTANT_EN']) {
    const policy = resolveTimedSessionPolicy({ exam: { code }, attemptMode: 'exam' });
    assert.equal(policy.durationSeconds, 1200);
    assert.equal(policy.allowEarlySubmission, true);
    assert.equal(policy.earlySubmissionPolicy, 'profile-explicitly-allowed');
  }
  const groupC = resolveTimedSessionPolicy({ exam: { code: 'AHC_JA_PA_EN' }, attemptMode: 'exam' });
  assert.equal(groupC.allowEarlySubmission, false);
  const explicitBlock = resolveTimedSessionPolicy({
    exam: { code: 'AHC_RO_ARO_EN', profile_configuration: { timed_practice: { allowEarlySubmission: false } } },
    attemptMode: 'exam'
  });
  assert.equal(explicitBlock.allowEarlySubmission, false);
});

test('AHC Hindi passages require Mangal Unicode and supported passage formatting', () => {
  assert.match(validateAhcTypingPassage('AHC_JA_PA_HI_MANGAL',words(250),'normal',{fontFamily:'auto'}),/Mangal Unicode/);
  assert.equal(validateAhcTypingPassage('AHC_JA_PA_HI_MANGAL',words(250),'normal',{fontFamily:'mangal'}),null);
  assert.match(validateAhcTypingPassage('AHC_JA_PA_EN',words(300),'unsupported'),/does not support/);
});

test('AHC profile overrides retain the base identity and allow a deliberate marks adjustment', () => {
  const profile=getAhcTypingProfile({
    code:'AHC_JA_PA_EN',
    profile_configuration:JSON.stringify({ahc_typing_config:{minimumMarks:12,targetWords:300}})
  });
  assert.equal(profile.minimumMarks,12);
  assert.equal(profile.targetWords,300);
  assert.equal(profile.group,'AHC Group C');
});

test('AHC profiles are exposed through the native exam API, not the retired AR catalogue', async () => {
  const api=await readFile(new URL('../src/index.js',import.meta.url),'utf8');
  const migration=await readFile(new URL('../migrations/0026_document_scoped_exam_profiles.sql',import.meta.url),'utf8');
  assert.match(api,/getAhcTypingProfile\(normalized\)/);
  assert.match(api,/ahc_typing_config/);
  assert.doesNotMatch(api,/registerArExamProfileRoutes/);
  for(const code of Object.keys(AHC_TYPING_PROFILES)){
    assert.match(migration,new RegExp(code));
  }
  assert.match(migration,/UPDATE examinations SET status = 'active'/);
});

test('AHC administrator overrides cannot replace profile identity or qualification status', () => {
  const base = AHC_TYPING_PROFILES.AHC_STENO_EN;
  const profile = getAhcTypingProfile({
    code: 'AHC_STENO_EN',
    profile_configuration: { ahc_typing_config: {
      language: 'Hindi', posts: ['Fake'], practiceOnly: false,
      scoringStrategy: 'fake_strategy',
      shorthandComponent: { status: 'complete', maximumMarks: 0 },
      targetWords: 0, minimumNetWpm: 0, maximumMarks: 1001,
      minimumMarks: 999, durationSeconds: 600
    } }
  });
  assert.equal(profile.language, base.language);
  assert.deepEqual(profile.posts, base.posts);
  assert.equal(profile.practiceOnly, true);
  assert.equal(profile.scoringStrategy, base.scoringStrategy);
  assert.deepEqual(profile.shorthandComponent, base.shorthandComponent);
  assert.equal(profile.targetWords, base.targetWords);
  assert.equal(profile.minimumNetWpm, base.minimumNetWpm);
  assert.equal(profile.maximumMarks, base.maximumMarks);
  assert.equal(profile.minimumMarks, base.minimumMarks);
  assert.equal(profile.durationSeconds, 600);
});

test('AHC scoring overrides accept valid values but reject invalid numbers and mark relationships', () => {
  const valid = getAhcTypingProfile({
    code: 'AHC_JA_PA_EN',
    profile_configuration: { ahc_typing_config: {
      targetWords: 320, minimumNetWpm: 32, maximumMarks: 30,
      minimumMarks: 12, durationSeconds: 900
    } }
  });
  assert.equal(valid.targetWords, 320);
  assert.equal(valid.minimumNetWpm, 32);
  assert.equal(valid.maximumMarks, 30);
  assert.equal(valid.minimumMarks, 12);
  assert.equal(valid.durationSeconds, 900);

  const invalid = getAhcTypingProfile({
    code: 'AHC_JA_PA_EN',
    profile_configuration: { ahc_typing_config: {
      targetWords: 0, minimumNetWpm: -1, maximumMarks: 0,
      minimumMarks: 999, durationSeconds: 0
    } }
  });
  const base = AHC_TYPING_PROFILES.AHC_JA_PA_EN;
  assert.equal(invalid.targetWords, base.targetWords);
  assert.equal(invalid.minimumNetWpm, base.minimumNetWpm);
  assert.equal(invalid.maximumMarks, base.maximumMarks);
  assert.equal(invalid.minimumMarks, base.minimumMarks);
  assert.equal(invalid.durationSeconds, base.durationSeconds);
  assert.ok(Number.isFinite(invalid.minimumKeystrokes));
});
