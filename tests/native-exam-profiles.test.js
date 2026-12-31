import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import {
  APPROVED_NATIVE_EXAM_PROFILE_CODES,
  NATIVE_EXAM_PROFILES,
  getNativeExamProfile,
  isApprovedNativeExamProfileCode,
  evaluateNativeExamTyping,
  validateNativeExamPassage
} from '../src/native-exam-profiles.js';
import { getPracticeInputPolicy, getEvaluationPresentation } from '../src/practice-profile-policy.js';
import { analyzeTyping, countKeystrokes } from '../src/typing-evaluator.js';
import { resolveTimedSessionPolicy } from '../src/timed-session-policy.js';

function analysis({referenceWords=400,typedWords=400,fullMistakes=0,halfMistakes=0,wordErrorCount=fullMistakes+halfMistakes,unattemptedWords=0,correctCharacters=2000}={}) {
  return {
    rows:[],
    wordStats:{referenceWords,typedWords,unattemptedWords,exactWords:Math.max(0,typedWords-fullMistakes-halfMistakes)},
    characterStats:{correctCharacters},
    summary:{fullMistakes,halfMistakes,wordErrorCount}
  };
}

test('native catalogue contains only the 23 SSC, RRB NTPC and CAPF profiles in the supplied rules document', () => {
  assert.equal(Object.keys(NATIVE_EXAM_PROFILES).length,23);
  assert.deepEqual(Object.keys(NATIVE_EXAM_PROFILES),APPROVED_NATIVE_EXAM_PROFILE_CODES);
  assert.equal(Object.keys(NATIVE_EXAM_PROFILES).filter(code=>code.startsWith('SSC_')).length,5);
  assert.equal(Object.keys(NATIVE_EXAM_PROFILES).filter(code=>code.startsWith('RRB_')).length,4);
  assert.equal(Object.keys(NATIVE_EXAM_PROFILES).filter(code=>code.startsWith('CAPF_')).length,14);
  for(const code of ['RRB_NTPC_2024_CBTST_EN','CAPF_DIRECT_2023_CRPF_HCM_EN','CAPF_LDCE_2024_CRPF_HCM_EN','SSC_CHSL_2026_LDC_JSA_EN_SCRIBE','DELHI_POLICE_HC_AWOTPO_2025_EN']){
    assert.equal(isApprovedNativeExamProfileCode(code),false,code+' must not be active');
    assert.equal(Object.hasOwn(NATIVE_EXAM_PROFILES,code),false,code+' must not be in the public registry');
  }
  assert.ok(getNativeExamProfile('CAPF_DIRECT_2023_CRPF_HCM_EN'),'historical result scoring lookup must remain available');
  for(const code of ['SSC_CHSL_2025_LDC_JSA_EN','SSC_CHSL_2025_LDC_JSA_HI','SSC_CHSL_2025_DEO_EN','SSC_CHSL_2025_DEO_A_EN']) assert.equal(getNativeExamProfile(code),null,code+' must be removed from the runtime registry');
});

test('native profile operational overrides are read from stored D1 configuration without changing identity or provenance', () => {
  const configured = getNativeExamProfile({
    code: 'SSC_CHSL_2026_LDC_JSA_EN',
    profile_configuration: JSON.stringify({ native_exam_config: { durationSeconds: 720, minimumWpm: 38, keyboardOptions: ['English (US)', 'Dvorak'], practiceOnly: true, family: 'OTHER', scoringStrategy: 'unregistered_algorithm', sourceStatus: 'forged', sourceUrl: 'https://invalid.example' } })
  });
  assert.equal(configured.durationSeconds, 720);
  assert.equal(configured.minimumWpm, 38);
  assert.deepEqual(configured.keyboardOptions, ['English (US)']);
  assert.equal(configured.defaultKeyboard, 'English (US)');
  assert.equal(configured.practiceOnly, true);
  assert.equal(configured.code, 'SSC_CHSL_2026_LDC_JSA_EN');
  assert.equal(configured.family, 'SSC');
  assert.equal(configured.scoringStrategy, 'ssc_typing_error_percentage_v1');
  assert.equal(configured.sourceStatus, 'official_2026_notice_and_2022_mistake_guidelines_verified');
  assert.notEqual(configured.sourceUrl, 'https://invalid.example');
});

test('SSC Hindi correct-stroke totals preserve decomposed nukta stroke units', () => {
  const profile = getNativeExamProfile('SSC_CHSL_2026_LDC_JSA_HI');
  const word = 'क़िला';
  const analysisResult = analyzeTyping(word, word);
  const score = evaluateNativeExamTyping({
    analysis: analysisResult,
    typedText: word,
    durationSeconds: 600,
    profile,
    candidateCategory: 'UR'
  });
  assert.equal(analysisResult.characterStats.correctStrokes, countKeystrokes(word));
  assert.equal(score.correctStrokes, countKeystrokes(word));
  assert.equal(score.correctKeystrokesPerHour, countKeystrokes(word) * 6);
});

test('SSC full-half scoring promotes spelling to full and counts each combined half category', () => {
  const profile = getNativeExamProfile('SSC_CHSL_2026_LDC_JSA_EN');
  const analysisResult = {
    summary: { fullMistakes: 0, halfMistakes: 2, wordErrorCount: 2 },
    wordStats: { referenceWords: 100, typedWords: 97, unattemptedWords: 3, spellingErrors: 1, exactWords: 95 },
    characterStats: { correctCharacters: 950, correctStrokes: 1000 },
    rows: [
      { status: 'partial', errorType: 'spelling', spacingError: null },
      { status: 'partial', errorType: 'case-and-punctuation', spacingError: null }
    ]
  };
  const score = evaluateNativeExamTyping({
    analysis: analysisResult, typedText: 'x'.repeat(1000), durationSeconds: 600,
    profile, candidateCategory: 'UR'
  });
  assert.equal(score.fullMistakes, 4);
  assert.equal(score.halfMistakes, 2);
  assert.equal(score.totalMistakes, 5);
  assert.equal(score.errorPercentage, 5);
});

test('SSC CGL DEST does not convert an untouched trailing passage tail into typed-word errors', () => {
  const profile = getNativeExamProfile('SSC_CGL_2026_DEST_EN');
  const score = evaluateNativeExamTyping({
    analysis: {
      summary: { fullMistakes: 0, halfMistakes: 2, wordErrorCount: 2 },
      wordStats: { referenceWords: 100, typedWords: 97, unattemptedWords: 3, spellingErrors: 1, exactWords: 95 },
      characterStats: { correctCharacters: 950, correctStrokes: 1000 },
      rows: [
        { status: 'partial', errorType: 'spelling', spacingError: null },
        { status: 'partial', errorType: 'case-and-punctuation', spacingError: null }
      ]
    },
    typedText: 'x'.repeat(1000), durationSeconds: 900, profile
  });
  assert.equal(score.fullMistakes, 1);
  assert.equal(score.halfMistakes, 2);
  assert.equal(score.errorCount, 2);
  assert.equal(score.errorPercentage, 2.06);
});

test('SSC Hindi speed uses correct Unicode strokes while retaining grapheme diagnostics', () => {
  const profile = getNativeExamProfile('SSC_CHSL_2026_LDC_JSA_HI');
  const analysisResult = analyzeTyping('कर्म', 'कर्म');
  const score = evaluateNativeExamTyping({
    analysis: analysisResult,
    typedText: 'कर्म',
    durationSeconds: 600,
    profile,
    candidateCategory: 'UR'
  });
  assert.equal(analysisResult.characterStats.correctCharacters, 2);
  assert.equal(analysisResult.characterStats.correctStrokes, 4);
  assert.equal(score.correctStrokes, 4);
  assert.equal(score.correctKeystrokesPerHour, 24);
  assert.equal(score.netWPM, 0.08);
});

test('SSC CHSL LDC/JSA English and Hindi have separate ten-minute speed and category gates', () => {
  const en=getNativeExamProfile('SSC_CHSL_2026_LDC_JSA_EN');
  const hi=getNativeExamProfile('SSC_CHSL_2026_LDC_JSA_HI');
  assert.equal(en.durationSeconds,600);
  assert.equal(en.minimumWpm,35);
  assert.equal(en.minimumKeystrokesPerHour,10500);
  assert.equal(en.errorLimitsByCategory.UR,7);
  assert.equal(en.errorLimitsByCategory.EWS,10);
  assert.equal(hi.minimumWpm,30);
  assert.equal(hi.minimumKeystrokesPerHour,9000);
  const score=evaluateNativeExamTyping({
    analysis:analysis({referenceWords:350,typedWords:350,fullMistakes:15,halfMistakes:10,wordErrorCount:20,correctCharacters:1750}),
    typedText:'x'.repeat(1750),durationSeconds:600,profile:en,candidateCategory:'UR'
  });
  assert.equal(score.errorPercentage,5.71);
  assert.equal(score.speedGateMet,true);
  assert.equal(score.errorGateMet,true);
  assert.equal(score.qualified,true);
});

test('SSC category-based error gates require a recorded candidate category instead of assuming UR', () => {
  const profile=getNativeExamProfile('SSC_CHSL_2026_LDC_JSA_EN');
  const attempt={
    analysis:analysis({referenceWords:100,typedWords:100,fullMistakes:8,halfMistakes:0,wordErrorCount:8,correctCharacters:500}),
    typedText:'x'.repeat(500),durationSeconds:600,profile
  };
  const missing=evaluateNativeExamTyping(attempt);
  assert.equal(missing.categoryUsed,null);
  assert.equal(missing.categoryRequired,true);
  assert.equal(missing.categoryStatus,'not-set');
  assert.equal(missing.maximumErrorPercentage,null);
  assert.equal(missing.errorGateMet,false);

  const obc=evaluateNativeExamTyping({...attempt,candidateCategory:'OBC'});
  assert.equal(obc.maximumErrorPercentage,10);
  assert.equal(obc.categoryUsed,'OBC');
  assert.equal(obc.errorGateMet,true);

  const ur=evaluateNativeExamTyping({...attempt,candidateCategory:'UR'});
  assert.equal(ur.maximumErrorPercentage,7);
  assert.equal(ur.categoryUsed,'UR');
  assert.equal(ur.errorGateMet,false);
});

test('all active SSC profiles disable unspecified Delete and arrow navigation by simulator default', () => {
  for(const code of ['SSC_CHSL_2026_LDC_JSA_EN','SSC_CHSL_2026_LDC_JSA_HI','SSC_CHSL_2026_DEO_EN','SSC_CHSL_2026_DEO_A_EN','SSC_CGL_2026_DEST_EN']){
    const profile=getNativeExamProfile(code);
    assert.equal(profile.deleteAllowed,false,code);
    assert.equal(profile.arrowKeysAllowed,false,code);
    assert.match(profile.editingControlsStatus,/not specified/);
  }
});

test('SSC typing error percentages count an untouched trailing passage tail as omitted words', () => {
  const chsl=getNativeExamProfile('SSC_CHSL_2026_LDC_JSA_EN');
  const deo=getNativeExamProfile('SSC_CHSL_2026_DEO_EN');
  const deoGradeA=getNativeExamProfile('SSC_CHSL_2026_DEO_A_EN');
  for (const profile of [chsl,deo,deoGradeA]) {
    const score=evaluateNativeExamTyping({
      analysis:analysis({referenceWords:100,typedWords:50,fullMistakes:0,halfMistakes:0,wordErrorCount:0,unattemptedWords:50,correctCharacters:250}),
      typedText:'x'.repeat(250),durationSeconds:profile.durationSeconds,profile
    });
    assert.equal(score.errorPercentage,50,profile.code+' must count untyped passage words as full omissions under SSC typing guidance');
    assert.equal(score.fullMistakes,50,profile.code);
    assert.equal(score.errorCount,50,profile.code);
  }
  assert.equal(evaluateNativeExamTyping({
    analysis:analysis({referenceWords:100,typedWords:50,fullMistakes:0,halfMistakes:0,wordErrorCount:0,unattemptedWords:50,correctCharacters:250}),
    typedText:'x'.repeat(250),durationSeconds:600,profile:chsl
  }).errorGateMet,false);
  assert.equal(evaluateNativeExamTyping({
    analysis:analysis({referenceWords:100,typedWords:50,fullMistakes:0,halfMistakes:0,wordErrorCount:0,unattemptedWords:50,correctCharacters:250}),
    typedText:'x'.repeat(250),durationSeconds:900,profile:deo
  }).errorGateMet,true);
});

test('SSC CHSL 2026 uses the supplied CHSL error formula but remains practice-labelled pending cycle confirmation', () => {
  const profile=getNativeExamProfile('SSC_CHSL_2026_LDC_JSA_EN');
  assert.equal(profile.scoringStrategy,'ssc_typing_error_percentage_v1');
  assert.equal(profile.errorLimitsByCategory.UR,7);
  assert.equal(profile.errorLimitsByCategory.OBC,10);
  assert.equal(profile.practiceOnly,true);
});

test('SSC DEO variants use 8000 and 15000 KDPH with the 15-minute session', () => {
  const standard=getNativeExamProfile('SSC_CHSL_2026_DEO_EN');
  const gradeA=getNativeExamProfile('SSC_CHSL_2026_DEO_A_EN');
  assert.equal(standard.durationSeconds,900);
  assert.equal(standard.minimumKeystrokesPerHour,8000);
  assert.equal(gradeA.durationSeconds,900);
  assert.equal(gradeA.minimumKeystrokesPerHour,15000);
  assert.equal(gradeA.maximumErrorPercentage,undefined);
  assert.equal(gradeA.practiceOnly,false);
});

test('SSC CGL DEST diagnostic uses total typed words as its error denominator and does not invent a qualification gate', () => {
  const profile=getNativeExamProfile('SSC_CGL_2026_DEST_EN');
  assert.equal(profile.minimumKeystrokesPerHour,8000);
  const score=evaluateNativeExamTyping({
    analysis:analysis({referenceWords:100,typedWords:50,fullMistakes:5,halfMistakes:2,wordErrorCount:6,unattemptedWords:50}),
    typedText:'x'.repeat(250),durationSeconds:900,profile
  });
  assert.equal(score.errorPercentage,12);
  assert.equal(score.maximumErrorPercentage,null,'do not assume UR for a category-specific reference threshold');
  assert.equal(score.errorGateMet,true);
  const urScore=evaluateNativeExamTyping({analysis:analysis({referenceWords:100,typedWords:50,fullMistakes:5,halfMistakes:2,wordErrorCount:6,unattemptedWords:50}),typedText:'x'.repeat(250),durationSeconds:900,profile,candidateCategory:'UR'});
  assert.equal(urScore.maximumErrorPercentage,20);
  assert.equal(score.practiceOnly,true);
  assert.equal(score.qualified,false);

  const aboveReference=evaluateNativeExamTyping({
    analysis:analysis({referenceWords:100,typedWords:50,fullMistakes:13,wordErrorCount:13,unattemptedWords:50}),
    typedText:'x'.repeat(250),durationSeconds:900,profile,candidateCategory:'UR'
  });
  assert.equal(aboveReference.errorPercentage,26);
  assert.equal(aboveReference.errorGateMet,false);
});

test('RRB NTPC CEN 06/2025 graduate and CEN 07/2025 undergraduate keep independent language profiles', () => {
  const graduate=getNativeExamProfile('RRB_NTPC_2025_CEN06_CBTST_EN');
  const undergraduate=getNativeExamProfile('RRB_NTPC_2025_CEN07_CBTST_HI');
  assert.equal(graduate.durationSeconds,600);
  assert.equal(graduate.minimumNetWpm,30);
  assert.equal(graduate.minimumAttemptedWords,300);
  assert.equal(undergraduate.minimumNetWpm,25);
  assert.equal(undergraduate.minimumAttemptedWords,250);
  assert.equal(graduate.backspaceRule,'disabled');
  assert.equal(graduate.retypeAllowed,true);
  assert.equal(graduate.practiceOnly,true);
  const score=evaluateNativeExamTyping({
    analysis:analysis({typedWords:400,fullMistakes:30,wordErrorCount:30}),
    typedText:'word '.repeat(400),durationSeconds:600,profile:graduate
  });
  assert.equal(score.errorCount,10);
  assert.equal(score.netWPM,30);
  assert.equal(score.qualified,true);
});

test('active RRB NTPC profiles use the minimum-word gate and five-minute break sequence', () => {
  const codes = [
    'RRB_NTPC_2025_CEN06_CBTST_EN',
    'RRB_NTPC_2025_CEN06_CBTST_HI',
    'RRB_NTPC_2025_CEN07_CBTST_EN',
    'RRB_NTPC_2025_CEN07_CBTST_HI'
  ];
  for (const code of codes) {
    const profile = getNativeExamProfile(code);
    assert.equal(profile.requireFullPassageCompletion, false, code);
    assert.equal(profile.warmupSeconds, 60, code);
    assert.equal(profile.breakSeconds, 300, code);
    const partial = evaluateNativeExamTyping({
      analysis: analysis({
        referenceWords: 400, typedWords: 300, fullMistakes: 0,
        halfMistakes: 0, wordErrorCount: 0, unattemptedWords: 100
      }),
      typedText: 'word '.repeat(300),
      durationSeconds: 600,
      profile
    });
    assert.equal(partial.speedGateMet, true, code);
    assert.equal(partial.minimumWordsMet, true, code);
    assert.equal(partial.qualified, true, code);
  }
});

test('RRB NTPC accepts a partial retype after one complete passage has been verified', () => {
  const profile = getNativeExamProfile('RRB_NTPC_2025_CEN06_CBTST_EN');
  const score = evaluateNativeExamTyping({
    analysis: analysis({
      referenceWords: 600,
      typedWords: 400,
      fullMistakes: 0,
      halfMistakes: 0,
      wordErrorCount: 0,
      unattemptedWords: 200
    }),
    typedText: 'word '.repeat(400),
    durationSeconds: 600,
    profile,
    fullPassageCompleted: true
  });
  assert.equal(score.minimumWordsMet, true);
  assert.equal(score.fullPassageCompleted, true);
  assert.equal(score.speedGateMet, true);
  assert.equal(score.qualified, true);
});

test('RRB NTPC counts internal omissions once while excluding the unattempted passage tail once', () => {
  const profile = {
    scoringStrategy: 'rrb_ntpc_cbtst_v1',
    requireFullPassageCompletion: false,
    errorRelaxationPercentage: 5,
    minimumNetWpm: 15,
    minimumAttemptedWords: 100
  };
  const score = evaluateNativeExamTyping({
    analysis: analysis({
      referenceWords: 312,
      typedWords: 200,
      fullMistakes: 12,
      halfMistakes: 0,
      wordErrorCount: 12,
      unattemptedWords: 100,
      correctCharacters: 1000
    }),
    typedText: 'x'.repeat(1000),
    durationSeconds: 600,
    profile
  });
  // Twelve internal omissions less the ten-error 5% allowance leave two
  // penalized errors: 200 - (2 * 10) = 180 words over ten minutes.
  assert.equal(score.errorCount, 2);
  assert.equal(score.netWPM, 18);
});

test('RRB qualification uses the configured minimum attempted words and speed without inventing a full-passage gate', () => {
  const profile = getNativeExamProfile('RRB_NTPC_2025_CEN06_CBTST_EN');
  assert.equal(profile.requireFullPassageCompletion,false);
  const partialPassage = evaluateNativeExamTyping({
    analysis: analysis({referenceWords:400,typedWords:300,unattemptedWords:100,fullMistakes:0,halfMistakes:0,wordErrorCount:0}),
    typedText:'word '.repeat(300),
    durationSeconds:600,
    profile,
    fullPassageCompleted:false
  });
  assert.equal(partialPassage.minimumWordsMet,true);
  assert.equal(partialPassage.errorPercentage,0);
  assert.equal(partialPassage.speedGateMet,true);
  assert.equal(partialPassage.qualified,true);

  const partialRetype = evaluateNativeExamTyping({
    analysis: analysis({referenceWords:800,typedWords:500,unattemptedWords:300,fullMistakes:0,halfMistakes:0,wordErrorCount:0}),
    typedText:'word '.repeat(500),
    durationSeconds:600,
    profile,
    fullPassageCompleted:true
  });
  assert.equal(partialRetype.minimumWordsMet,true);
  assert.equal(partialRetype.speedGateMet,true);
  assert.equal(partialRetype.qualified,true);
});


test('RRB session metadata migration is scoped to the four active cycle-language profiles', () => {
  const migration = readFileSync(new URL('../migrations/0038_reconcile_rrb_ntpc_session_metadata.sql', import.meta.url), 'utf8');
  for (const code of [
    'RRB_NTPC_2025_CEN06_CBTST_EN',
    'RRB_NTPC_2025_CEN06_CBTST_HI',
    'RRB_NTPC_2025_CEN07_CBTST_EN',
    'RRB_NTPC_2025_CEN07_CBTST_HI'
  ]) assert.ok(migration.includes(code), code);
  assert.match(migration, /json_set\([\s\S]*'\$\.break_seconds', 300[\s\S]*'\$\.require_full_passage_completion', json\('false'\)/);
  assert.match(migration, /json_extract\(profile_configuration, '\$\.native_exam_profile'\) = code/);
  assert.match(migration, /status = 'active'/);
  assert.doesNotMatch(migration, /DROP|TRUNCATE|DELETE/i);
});

test('CAPF direct profiles preserve force-specific Backspace and the supplied paper-to-screen mode', () => {
  const expected={
    BSF:['paper-to-screen','disabled',false,false],
    CRPF:['paper-to-screen','disabled',false,false],
    CISF:['paper-to-screen','disabled',false,false],
    ITBP:['paper-to-screen','disabled',false,false],
    SSB:['paper-to-screen','full',false,false],
    AR:['paper-to-screen','disabled',false,false]
  };
  for(const [force,[mode,backspace,del,arrows,modes=[mode]]] of Object.entries(expected)){
    const enCode=force==='AR'?'CAPF_DIRECT_2024_AR_HAV_CLERK_EN':'CAPF_DIRECT_2024_'+force+'_HCM_EN';
    const hiCode=force==='AR'?'CAPF_DIRECT_2024_AR_HAV_CLERK_HI':'CAPF_DIRECT_2024_'+force+'_HCM_HI';
    const en=getNativeExamProfile(enCode), hi=getNativeExamProfile(hiCode);
    assert.equal(en.durationSeconds,600);
    assert.equal(en.minimumWpm,35);
    assert.equal(en.errorAllowancePercentage,5);
    assert.equal(en.excessErrorPenaltyWords,10);
    assert.equal(en.inputMode,mode);
    assert.deepEqual(en.inputModeOptions,modes);
    assert.deepEqual(en.passageFormats,force==='BSF'?['continuous']:['paragraph','continuous']);
    assert.equal(en.backspaceRule,backspace);
    assert.equal(en.deleteAllowed,del);
    assert.equal(en.arrowKeysAllowed,arrows);
    assert.equal(hi.minimumWpm,30);
    if(force==='CRPF') assert.deepEqual(hi.keyboardOptions,['Mangal InScript','Remington GAIL','Kruti Dev 010']);
    else assert.deepEqual(hi.keyboardOptions,['Mangal InScript','Remington GAIL']);
    assert.equal(hi.defaultKeyboard,'Mangal InScript');
    if(force==='CRPF') assert.deepEqual(hi.fontFamilyOptions,['mangal','kruti-dev-010']);
    else assert.deepEqual(hi.fontFamilyOptions,['mangal']);
    assert.equal(en.defaultFontFamily,'times-new-roman');
    assert.deepEqual(en.fontFamilyOptions,['times-new-roman']);
    assert.equal(en.fontFamilyLocked,true);
    assert.equal(hi.fontFamilyLocked,force!=='CRPF');
    assert.equal(en.passageWordTarget,350);
    assert.equal(hi.passageWordTarget,300);
    assert.match(en.editingControlsStatus,/not specified/);
  }
});

test('CAPF joint Hindi and English keyboard/font rules match the supplied matrix', () => {
  const hindi=getNativeExamProfile('CAPF_JOINT_HCM_HI');
  const english=getNativeExamProfile('CAPF_JOINT_HCM_EN');
  assert.deepEqual(hindi.keyboardOptions,['Mangal InScript','Remington GAIL']);
  assert.deepEqual(hindi.passageFormats,['continuous']);
  assert.deepEqual(english.passageFormats,['continuous']);
  assert.equal(hindi.defaultKeyboard,'Mangal InScript');
  assert.deepEqual(hindi.fontFamilyOptions,['mangal']);
  assert.deepEqual(english.fontFamilyOptions,['times-new-roman']);
  assert.equal(english.fontFamilyLocked,true);
  assert.equal(hindi.fontFamilyLocked,true);
  assert.equal(english.defaultFontFamily,'times-new-roman');
});

test('CAPF Times New Roman and Mangal font choices are supported in admin and timed typing UI', () => {
  const html=readFileSync(new URL('../admin-passages.html',import.meta.url),'utf8');
  const admin=readFileSync(new URL('../src/components/admin-passages.js',import.meta.url),'utf8');
  const engine=readFileSync(new URL('../src/components/typing-test-engine.js',import.meta.url),'utf8');
  const api=readFileSync(new URL('../src/index.js',import.meta.url),'utf8');
  const practicePage=readFileSync(new URL('../practice.html',import.meta.url),'utf8');
  assert.match(html,/value="times-new-roman">Times New Roman/);
  assert.match(admin,/native\?\.family==='CAPF'/);
  assert.ok(admin.includes('input[name="passage-format"]'));
  assert.match(admin,/allowedFormats/);
  assert.match(engine,/times-new-roman/);
  assert.match(api,/times-new-roman/);
  assert.match(api,/delhiPoliceHcmConfig/);
  assert.match(api,/branchPermittedOnly/);
  assert.match(practicePage,/type="module" src="\/src\/components\/practice\.js\?v=tsz-practice-20261228-r1"/);
});

test('CAPF five-percent forgiveness retains its fractional allowance instead of rounding it down', () => {
  const profile=getNativeExamProfile('CAPF_DIRECT_2024_BSF_HCM_EN');
  const score=evaluateNativeExamTyping({analysis:analysis({typedWords:101,fullMistakes:6,wordErrorCount:6}),typedText:'x'.repeat(505),durationSeconds:600,profile});
  assert.equal(score.errorCount,6);
  assert.equal(score.netWPM,9.15);
  const strokeBased=evaluateNativeExamTyping({analysis:analysis({typedWords:80,fullMistakes:6,wordErrorCount:6}),typedText:'x'.repeat(500),durationSeconds:600,profile});
  assert.equal(strokeBased.netWPM,8);
  assert.equal(strokeBased.ignoredErrors,4);
  assert.equal(strokeBased.excessErrors,2);
  assert.equal(strokeBased.penaltyWords,20);
});

test('native evaluator rejects an explicitly zero duration instead of substituting the profile duration', () => {
  const profile = getNativeExamProfile('CAPF_DIRECT_2024_BSF_HCM_EN');
  assert.throws(() => evaluateNativeExamTyping({
    analysis: analysis(),
    typedText: 'word '.repeat(400),
    durationSeconds: 0,
    profile
  }), /duration must be positive/);
});

test('CAPF scoring counts the untouched passage tail as omitted-word errors', () => {
  const profile = getNativeExamProfile('CAPF_DIRECT_2024_BSF_HCM_EN');
  const score = evaluateNativeExamTyping({
    analysis: analysis({referenceWords:100,typedWords:90,fullMistakes:2,wordErrorCount:2,unattemptedWords:10}),
    typedText: 'x'.repeat(450),
    durationSeconds: 600,
    profile
  });
  assert.equal(score.errorCount, 12);
  assert.equal(score.fullMistakes, 12);
  assert.equal(score.ignoredErrors, 4.5);
  assert.equal(score.excessErrors, 7.5);
  assert.equal(score.penaltyWords, 75);
  assert.equal(score.netWPM, 1.5);
});

test('CAPF direct scoring applies the five-percent exemption and ten-word penalty', () => {
  const profile=getNativeExamProfile('CAPF_DIRECT_2024_BSF_HCM_EN');
  const score=evaluateNativeExamTyping({
    analysis:analysis({typedWords:400,fullMistakes:24,wordErrorCount:24}),
    typedText:'x'.repeat(2000),durationSeconds:600,profile
  });
  assert.equal(score.errorCount,24);
  assert.equal(score.fullMistakes,24);
  assert.equal(score.halfMistakes,0);
  assert.equal(score.netWPM,36);
  assert.equal(score.minimumKeystrokes,1750);
  assert.equal(score.keystrokeGateMet,true);
  assert.equal(score.errorAllowancePercentage,5);
  assert.equal(score.ignoredErrors,20);
  assert.equal(score.excessErrors,4);
  assert.equal(score.penaltyWords,40);
  assert.equal(score.requirements.keystrokes.required,1750);
  assert.equal(score.qualified,true);
  assert.equal(validateNativeExamPassage(profile,'word '.repeat(349),profile.passageFormats[0]),null);
});

test('CAPF joint mode locks editing and applies the nodal five-percent / ten-word rule', () => {
  for(const code of ['CAPF_JOINT_HCM_EN','CAPF_JOINT_HCM_HI']){
    const profile=getNativeExamProfile(code);
    assert.equal(profile.errorAllowancePercentage,5);
    assert.equal(profile.excessErrorPenaltyWords,10);
    assert.equal(profile.backspaceRule,'disabled');
    assert.equal(profile.deleteAllowed,false);
    assert.equal(profile.arrowKeysAllowed,false);
    assert.match(profile.errorClassificationStatus,/half_mistakes_(?:disabled|not_used)/);
  }
});

test('CAPF force-specific input modes and Backspace settings match the supplied rules', () => {
  for(const force of ['BSF','CRPF','CISF','ITBP','SSB','AR']){
    const code=force==='AR'?'CAPF_DIRECT_2024_AR_HAV_CLERK_EN':'CAPF_DIRECT_2024_'+force+'_HCM_EN';
    const profile=getNativeExamProfile(code);
    const policy=getPracticeInputPolicy({code});
    assert.deepEqual(policy.allowedModes,['paper-to-screen'],force);
    assert.equal(policy.userMayChoose,false,force);
    assert.equal(profile.inputMode,'paper-to-screen',force);
  }
  const joint=getNativeExamProfile('CAPF_JOINT_HCM_EN');
  assert.deepEqual(joint.inputModeOptions,['paper-to-screen']);
  assert.equal(joint.inputMode,'paper-to-screen');
});

test('SSB timed setup exposes the permitted alternate interface instead of silently locking it away', async () => {
  const engine=await readFile(new URL('../src/components/typing-test-engine.js',import.meta.url),'utf8');
  assert.match(engine,/picker\.hidden=allowedDisplayModes\.length<=1/);
  assert.match(engine,/getInputModeForDisplayMode\(radio\.value\)/);
  assert.match(engine,/inputPolicy\.allowedModes\.includes\(requiredInputMode\)/);
  assert.match(engine,/resolvePracticeDisplayMode\(practiceDisplayExam\|\|passage\|\|\{input_mode:inputPolicy\.examMode\},value\)/);
});

test('timed session policy uses the configured durations and practice-only cycle restrictions', () => {
  const ssc=resolveTimedSessionPolicy({exam:{code:'SSC_CHSL_2026_LDC_JSA_EN'},attemptMode:'exam'});
  const rrb=resolveTimedSessionPolicy({exam:{code:'RRB_NTPC_2025_CEN07_CBTST_HI'},attemptMode:'exam'});
  const capf=resolveTimedSessionPolicy({exam:{code:'CAPF_DIRECT_2024_BSF_HCM_EN'},attemptMode:'exam'});
  assert.equal(ssc.durationSeconds,600);
  assert.equal(rrb.isTimed,true);
  assert.equal(rrb.attemptMode,'exam');
  assert.equal(rrb.durationSeconds,600);
  assert.equal(capf.durationSeconds,600);
});

test('the document-scope migration activates exactly the registered native profiles and retires extras', async () => {
  const migration=await readFile(new URL('../migrations/0026_document_scoped_exam_profiles.sql',import.meta.url),'utf8');
  for(const code of APPROVED_NATIVE_EXAM_PROFILE_CODES) assert.ok(migration.includes(code),code);
  assert.match(migration,/WHERE code NOT IN/);
  assert.doesNotMatch(migration,/\b(DROP|TRUNCATE|DELETE FROM)\b/i);
});

test('public and admin API allowlist includes AIIMS, AHC, UP Police and Delhi Police HCM, but excludes AWO/TPO', async () => {
  const api=await readFile(new URL('../src/index.js',import.meta.url),'utf8');
  assert.match(api,/getAiimsCreProfile\(normalized\)/);
  assert.match(api,/getAhcTypingProfile\(normalized\)/);
  assert.match(api,/getUpPoliceTypingProfile\(normalized\)/);
  assert.match(api,/getDelhiPoliceHcmProfile\(normalized\)/);
  assert.doesNotMatch(api,/getDelhiPoliceAwotpoProfile\(normalized\)/);
  assert.match(api,/filter\(exam => isApprovedExamProfileCode\(exam\.code\)\)/);
});
test('admin examination workspace exposes stored and resolved configuration for every approved profile', async () => {
  const api = await readFile(new URL('../src/index.js', import.meta.url), 'utf8');
  const page = await readFile(new URL('../admin-exams.html', import.meta.url), 'utf8');
  const component = await readFile(new URL('../src/components/admin-exams.js', import.meta.url), 'utf8');
  assert.match(api, /app\.get\('\/api\/admin\/exams'[\s\S]*?resolved_configuration/);
  assert.match(api, /filter\(exam => isApprovedExamProfileCode\(exam\.code\)\)/);
  assert.match(component, /exam\.profile_configuration/);
  assert.match(component, /exam\.resolved_configuration/);
  assert.match(component, /profileConfiguration/);
  assert.match(page, /id="exam-profile-configuration"/);
  assert.match(page, /id="exam-resolved-configuration"/);
});

test('catalogue cleanup removes only obsolete CHSL rows and isolates police configuration', async () => {
  const migration = await readFile(new URL('../migrations/0032_remove_duplicate_ssc_chsl_profiles_and_isolate_police_config.sql', import.meta.url), 'utf8');
  for (const code of ['SSC_CHSL_2025_LDC_JSA_EN','SSC_CHSL_2025_LDC_JSA_HI','SSC_CHSL_2025_DEO_EN','SSC_CHSL_2025_DEO_A_EN']) assert.ok(migration.includes(code));
  assert.match(migration, /DELETE FROM examinations/);
  assert.match(migration, /json_remove/);
  assert.doesNotMatch(migration, /DELETE FROM (passages|results|practice_sessions|student_profiles)/i);
});
test('catalogue cleanup migration is narrowly scoped and removes cross-profile police config', async () => { const migration = await readFile(new URL('../migrations/0032_remove_duplicate_ssc_chsl_profiles_and_isolate_police_config.sql', import.meta.url), 'utf8'); for (const code of ['SSC_CHSL_2025_LDC_JSA_EN','SSC_CHSL_2025_LDC_JSA_HI','SSC_CHSL_2025_DEO_EN','SSC_CHSL_2025_DEO_A_EN']) assert.ok(migration.includes(code)); assert.match(migration, /json_remove/); assert.doesNotMatch(migration, /DELETE FROM (passages|results|practice_sessions|student_profiles)/i); });

test('admin examination updates reject changes to an existing profile code or language',async()=>{const api=await readFile(new URL('../src/index.js',import.meta.url),'utf8');assert.match(api,/data\.code !== undefined && data\.code !== identity\.code/);assert.match(api,/data\.language !== undefined && data\.language !== identity\.language/);assert.match(api,/Examination profile code and language are immutable/);});


test('CAPF catalogue migration reconciles display mode and force-specific Backspace controls', async () => {
  const migration = await readFile(new URL('../migrations/0037_reconcile_capf_catalogue_typing_controls.sql', import.meta.url), 'utf8');
  for (const code of [
    'CAPF_DIRECT_2024_ITBP_HCM_EN','CAPF_DIRECT_2024_ITBP_HCM_HI',
    'CAPF_DIRECT_2024_CISF_HCM_EN','CAPF_DIRECT_2024_CISF_HCM_HI',
    'CAPF_DIRECT_2024_SSB_HCM_EN','CAPF_DIRECT_2024_SSB_HCM_HI',
    'CAPF_DIRECT_2024_AR_HAV_CLERK_EN','CAPF_DIRECT_2024_AR_HAV_CLERK_HI',
    'CAPF_JOINT_HCM_EN','CAPF_JOINT_HCM_HI'
  ]) assert.ok(migration.includes(code), code);
  assert.match(migration, /input_mode = 'paper-to-screen'/);
  assert.match(migration, /THEN 0/);
  assert.match(migration, /THEN 1/);
  assert.match(migration, /WHERE code IN/);
  assert.doesNotMatch(migration, /\\b(DROP|TRUNCATE|DELETE FROM)\\b/i);
});


test('native runtime resolver limits keyboard and font overrides to each profile approved choices', () => {
  const base = getNativeExamProfile('CAPF_DIRECT_2024_CRPF_HCM_HI');
  const valid = getNativeExamProfile({
    code: base.code,
    profile_configuration: { native_exam_config: {
      keyboardOptions: ['Mangal InScript', 'Kruti Dev 010'],
      defaultKeyboard: 'Kruti Dev 010',
      fontFamilyOptions: ['mangal'],
      defaultFontFamily: 'mangal'
    } }
  });
  assert.deepEqual(valid.keyboardOptions, ['Mangal InScript', 'Kruti Dev 010']);
  assert.equal(valid.defaultKeyboard, 'Kruti Dev 010');
  const narrowed = getNativeExamProfile({
    code: base.code,
    profile_configuration: { native_exam_config: {
      keyboardOptions: ['Kruti Dev 010'],
      fontFamilyOptions: ['mangal']
    } }
  });
  assert.deepEqual(narrowed.keyboardOptions, ['Kruti Dev 010']);
  assert.equal(narrowed.defaultKeyboard, 'Kruti Dev 010');
  assert.equal(narrowed.practiceOnly, base.practiceOnly);
  assert.deepEqual(valid.fontFamilyOptions, ['mangal']);
  assert.equal(valid.defaultFontFamily, 'mangal');

  const invalid = getNativeExamProfile({
    code: base.code,
    profile_configuration: { native_exam_config: {
      keyboardOptions: ['English (US)'],
      defaultKeyboard: 'English (US)',
      fontFamilyOptions: ['comic-sans'],
      defaultFontFamily: 'comic-sans',
      practiceOnly: false
    } }
  });
  assert.deepEqual(invalid.keyboardOptions, base.keyboardOptions);
  assert.equal(invalid.defaultKeyboard, base.defaultKeyboard);
  assert.deepEqual(invalid.fontFamilyOptions, base.fontFamilyOptions);
  assert.equal(invalid.defaultFontFamily, base.defaultFontFamily);
  assert.equal(invalid.practiceOnly, true);

  const lockedSsc = getNativeExamProfile({
    code: 'SSC_CHSL_2026_LDC_JSA_EN',
    profile_configuration: { native_exam_config: {
      keyboardOptions: ['Mangal'],
      defaultKeyboard: 'Mangal',
      keyboardLockedAtStart: false,
      languageChoiceLocked: false
    } }
  });
  assert.equal(lockedSsc.keyboardLockedAtStart, true);
  assert.equal(lockedSsc.languageChoiceLocked, true);
  assert.deepEqual(lockedSsc.keyboardOptions, ['English (US)']);
  assert.equal(lockedSsc.practiceOnly, true);

  const rrbHindi = getNativeExamProfile({
    code: 'RRB_NTPC_2025_CEN06_CBTST_HI',
    profile_configuration: { native_exam_config: {
      keyboardOptions: ['English (US)'],
      defaultKeyboard: 'English (US)'
    } }
  });
  assert.deepEqual(rrbHindi.keyboardOptions, getNativeExamProfile('RRB_NTPC_2025_CEN06_CBTST_HI').keyboardOptions);
  assert.equal(rrbHindi.defaultKeyboard, rrbHindi.keyboardOptions[0]);
  assert.ok(rrbHindi.keyboardOptions.includes(rrbHindi.defaultKeyboard));
  assert.equal(rrbHindi.practiceOnly, true);
});

test('native profile admin API rejects keyboard and font choices outside the selected profile', async () => {
  const api = await readFile(new URL('../src/index.js', import.meta.url), 'utf8');
  assert.match(api, /allowedKeyboards[\s\S]*?allowedKeyboards\.includes\(value\)/);
  assert.match(api, /candidate\.defaultKeyboard != null && !candidate\.keyboardOptions\.includes\(candidate\.defaultKeyboard\)/);
  assert.match(api, /allowedFonts[\s\S]*?allowedFonts\.includes\(value\)/);
  assert.match(api, /candidate\.defaultFontFamily != null && !candidate\.fontFamilyOptions\.includes\(candidate\.defaultFontFamily\)/);
  assert.match(api, /invalidKeyboard \|\| invalidFont \|\| invalidCategoryLimits/);
});

test('native SSC category error limits cannot introduce unapproved candidate categories', () => {
  const base = getNativeExamProfile('SSC_CHSL_2026_LDC_JSA_EN');
  assert.ok(base.errorLimitsByCategory);
  const valid = getNativeExamProfile({
    code: base.code,
    profile_configuration: { native_exam_config: { errorLimitsByCategory: { UR: 8, OBC: 11 } } }
  });
  assert.equal(valid.errorLimitsByCategory.UR, 8);
  assert.equal(valid.errorLimitsByCategory.OBC, 11);
  assert.equal(valid.errorLimitsByCategory.SC, base.errorLimitsByCategory.SC);
  assert.equal(valid.practiceOnly, base.practiceOnly);

  const invalid = getNativeExamProfile({
    code: base.code,
    profile_configuration: { native_exam_config: {
      errorLimitsByCategory: { UR: 8, 'UNAPPROVED-CATEGORY': 1 },
      practiceOnly: false
    } }
  });
  assert.deepEqual(invalid.errorLimitsByCategory, base.errorLimitsByCategory);
  assert.equal(invalid.practiceOnly, true);

  const noCategoryProfile = getNativeExamProfile('CAPF_DIRECT_2024_CRPF_HCM_EN');
  const injected = getNativeExamProfile({
    code: noCategoryProfile.code,
    profile_configuration: { native_exam_config: { errorLimitsByCategory: { UR: 1 } } }
  });
  assert.equal(injected.errorLimitsByCategory, undefined);
  assert.equal(injected.practiceOnly, true);
});

test('native profile admin API validates category names against the selected profile', async () => {
  const api = await readFile(new URL('../src/index.js', import.meta.url), 'utf8');
  assert.match(api, /allowedCategories[\s\S]*?Object\.keys\(base\.errorLimitsByCategory\)/);
  assert.match(api, /!allowedCategories\.includes\(category\)/);
  assert.match(api, /invalidKeyboard \\|\\| invalidFont \\|\\| invalidCategoryLimits/);
});


test('RRB scoring exposes the five-percent allowance and ten-word deductions in the saved score', () => {
  const profile = getNativeExamProfile('RRB_NTPC_2025_CEN06_CBTST_EN');
  const score = evaluateNativeExamTyping({
    analysis: analysis({referenceWords:400,typedWords:400,fullMistakes:30,halfMistakes:0,wordErrorCount:30}),
    typedText:'x'.repeat(2000),durationSeconds:600,profile
  });
  assert.equal(score.rawErrors,30);
  assert.equal(score.ignoredErrors,20);
  assert.equal(score.excessErrors,10);
  assert.equal(score.penaltyWords,100);
  assert.equal(score.errorAllowancePercentage,5);
  assert.equal(score.netWPM,30);
  assert.equal(score.requirements.errorAllowance.ignoredErrors,20);
  assert.equal(score.requirements.errorAllowance.penaltyWords,100);
  assert.equal(score.requirements.netWPM.required,30);
  assert.equal(score.requirements.attemptedWords.required,300);
});

test('CAPF uses the explicit configured keystroke threshold and exposes every qualifying gate', () => {
  const profile = getNativeExamProfile('CAPF_DIRECT_2024_BSF_HCM_EN');
  const score = evaluateNativeExamTyping({
    analysis:analysis({referenceWords:400,typedWords:400,fullMistakes:24,wordErrorCount:24}),
    typedText:'x'.repeat(2000),durationSeconds:600,profile
  });
  assert.equal(score.minimumKeystrokes,1750);
  assert.equal(score.requirements.wpm.required,35);
  assert.equal(score.requirements.wpm.met,true);
  assert.equal(score.requirements.keystrokes.required,1750);
  assert.equal(score.requirements.keystrokes.met,true);
  assert.equal(score.requirements.errorAllowance.required,5);
  assert.equal(score.requirements.errorAllowance.ignoredErrors,20);
  assert.equal(score.requirements.errorAllowance.excessErrors,4);
});

test('result detail renders native profile qualification gates and penalty breakdown', async () => {
  const component = await readFile(new URL('../src/components/result-detail.js', import.meta.url), 'utf8');
  assert.match(component, /renderQualificationBreakdown/);
  assert.match(component, /Qualification requirements/);
  assert.match(component, /Ignored:/);
  assert.match(component, /categoryRequired/);
});

test('native runtime resolver never expands a profile input-mode allowlist', () => {
  const capf = getNativeExamProfile('CAPF_DIRECT_2024_BSF_HCM_EN');
  const injected = getNativeExamProfile({
    code: capf.code,
    profile_configuration: { native_exam_config: {
      inputMode: 'screen-to-screen',
      inputModeOptions: ['screen-to-screen']
    } }
  });
  assert.equal(injected.inputMode, 'paper-to-screen');
  assert.deepEqual(injected.inputModeOptions, ['paper-to-screen']);
  assert.equal(injected.practiceOnly, true);

  const narrowed = getNativeExamProfile({
    code: 'SSC_CHSL_2026_DEO_EN',
    profile_configuration: { native_exam_config: {
      inputModeOptions: ['screen-to-screen'],
      inputMode: 'screen-to-screen'
    } }
  });
  assert.deepEqual(narrowed.inputModeOptions, ['screen-to-screen']);
  assert.equal(narrowed.inputMode, 'screen-to-screen');
  assert.equal(narrowed.practiceOnly, false);
});

test('native RRB profiles cannot disable full-passage completion and error allowances stay bounded', () => {
  const base = getNativeExamProfile('RRB_NTPC_2024_CBTST_EN');
  const attemptedOverride = getNativeExamProfile({
    code: base.code,
    profile_configuration: { native_exam_config: {
      requireFullPassageCompletion: false,
      errorRelaxationPercentage: 500
    } }
  });
  assert.equal(attemptedOverride.requireFullPassageCompletion, true);
  assert.equal(attemptedOverride.errorRelaxationPercentage, base.errorRelaxationPercentage);
  assert.equal(attemptedOverride.practiceOnly, true);

  const allowedOverride = getNativeExamProfile({
    code: base.code,
    profile_configuration: { native_exam_config: {
      requireFullPassageCompletion: true,
      errorRelaxationPercentage: 4
    } }
  });
  assert.equal(allowedOverride.requireFullPassageCompletion, true);
  assert.equal(allowedOverride.errorRelaxationPercentage, 4);
  assert.equal(allowedOverride.practiceOnly, false);
});


test('joint CAPF HCM profile registry has one canonical definition per language', async () => {
  const source = await readFile(new URL('../src/native-exam-profiles.js', import.meta.url), 'utf8');
  assert.equal((source.match(/const code = 'CAPF_JOINT_HCM_'/gu) || []).length, 1);
  assert.equal(getNativeExamProfile('CAPF_JOINT_HCM_EN').practiceOnly, true);
  assert.equal(getNativeExamProfile('CAPF_JOINT_HCM_HI').practiceOnly, true);
});

test('native editing restrictions cannot be weakened by stored admin overrides', () => {
  for (const code of [
    'CAPF_DIRECT_2024_BSF_HCM_EN',
    'CAPF_DIRECT_2024_CRPF_HCM_EN',
    'CAPF_DIRECT_2024_CISF_HCM_EN',
    'CAPF_DIRECT_2024_ITBP_HCM_EN',
    'CAPF_DIRECT_2024_AR_HAV_CLERK_EN',
    'CAPF_JOINT_HCM_EN'
  ]) {
    const base = getNativeExamProfile(code);
    const configured = getNativeExamProfile({
      code,
      profile_configuration: { native_exam_config: {
        backspaceRule: 'full',
        deleteAllowed: true,
        arrowKeysAllowed: true,
        pasteDisabled: false,
        retypeAllowed: true
      } }
    });
    assert.equal(configured.backspaceRule, base.backspaceRule, code);
    assert.equal(configured.deleteAllowed, base.deleteAllowed, code);
    assert.equal(configured.arrowKeysAllowed, base.arrowKeysAllowed, code);
    assert.equal(configured.pasteDisabled, base.pasteDisabled, code);
    assert.equal(configured.retypeAllowed, base.retypeAllowed, code);
    assert.equal(configured.practiceOnly, true, code);
  }

  const ssb = getNativeExamProfile('CAPF_DIRECT_2024_SSB_HCM_EN');
  assert.equal(ssb.backspaceRule, 'full');
  assert.equal(ssb.practiceOnly, false);
});


test('SSC CHSL category error gate passes exactly at the UR boundary and fails immediately above it', () => {
  const profile = getNativeExamProfile('SSC_CHSL_2026_LDC_JSA_EN');
  const typedText = 'word '.repeat(350); // 1,750 key depressions over ten minutes.
  const atLimit = evaluateNativeExamTyping({
    analysis: analysis({
      referenceWords: 350,
      typedWords: 350,
      fullMistakes: 24,
      halfMistakes: 0,
      wordErrorCount: 24,
      correctCharacters: 1750
    }),
    typedText,
    durationSeconds: 600,
    profile,
    candidateCategory: 'UR'
  });
  const aboveLimit = evaluateNativeExamTyping({
    analysis: analysis({
      referenceWords: 350,
      typedWords: 350,
      fullMistakes: 25,
      halfMistakes: 0,
      wordErrorCount: 25,
      correctCharacters: 1750
    }),
    typedText,
    durationSeconds: 600,
    profile,
    candidateCategory: 'UR'
  });

  assert.equal(atLimit.errorPercentage, 6.86);
  assert.equal(atLimit.errorGateMet, true);
  assert.equal(atLimit.speedGateMet, true);
  assert.equal(atLimit.qualified, true);
  assert.equal(aboveLimit.errorPercentage, 7.14);
  assert.equal(aboveLimit.errorGateMet, false);
  assert.equal(aboveLimit.qualified, false);
});

test('SSC CHSL category-dependent scoring cannot qualify when the candidate category is missing', () => {
  const profile = getNativeExamProfile('SSC_CHSL_2026_LDC_JSA_EN');
  const score = evaluateNativeExamTyping({
    analysis: analysis({ referenceWords: 350, typedWords: 350, correctCharacters: 1750 }),
    typedText: 'word '.repeat(350),
    durationSeconds: 600,
    profile
  });

  assert.equal(score.speedGateMet, true);
  assert.equal(score.categoryRequired, true);
  assert.equal(score.categoryStatus, 'not-set');
  assert.equal(score.errorGateMet, false);
  assert.equal(score.qualified, false);
});

test('SSC spelling and combined case-plus-punctuation errors retain their distinct weighted classifications', () => {
  const profile = getNativeExamProfile('SSC_CHSL_2026_LDC_JSA_EN');
  const spelling = evaluateNativeExamTyping({
    analysis: analyzeTyping('quick', 'quik'),
    typedText: 'quik',
    durationSeconds: 600,
    profile,
    candidateCategory: 'UR'
  });
  const combined = evaluateNativeExamTyping({
    analysis: analyzeTyping('HELLO,', 'hello'),
    typedText: 'hello',
    durationSeconds: 600,
    profile,
    candidateCategory: 'UR'
  });

  assert.equal(spelling.fullMistakes, 1);
  assert.equal(spelling.halfMistakes, 0);
  assert.equal(spelling.errorCount, 1);
  assert.equal(combined.fullMistakes, 0);
  assert.equal(combined.halfMistakes, 2);
  assert.equal(combined.errorCount, 1);
  assert.equal(combined.errorPercentage, 100);
});
