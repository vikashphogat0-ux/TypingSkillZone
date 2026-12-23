import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  NATIVE_EXAM_PROFILES, getNativeExamProfile,
  validateNativeExamPassage, evaluateNativeExamTyping
} from '../src/native-exam-profiles.js';
import { getDelhiPoliceHcmProfile } from '../src/delhi-police-hcm-config.js';
import { resolveTimedSessionPolicy } from '../src/timed-session-policy.js';
import { getEvaluationPresentation } from '../src/practice-profile-policy.js';

const analysis = ({
  referenceWords = 400, typedWords = 400, unattemptedWords = 0,
  fullMistakes = 0, halfMistakes = 0, spellingErrors = 0, correctCharacters = 2000
} = {}) => ({
  summary: {
    fullMistakes, halfMistakes, totalMistakes: fullMistakes + halfMistakes / 2,
    wordErrorCount: fullMistakes + halfMistakes
  },
  wordStats: {
    referenceWords, typedWords, unattemptedWords, spellingErrors,
    exactWords: Math.max(0, typedWords - fullMistakes - halfMistakes)
  },
  characterStats: { correctCharacters },
  rows: []
});

test('native catalogue contains only SSC, Railway and CAPF; Delhi Police profiles remain dedicated', () => {
  const profiles = Object.values(NATIVE_EXAM_PROFILES);
  assert.equal(profiles.length, 46);
  assert.deepEqual(new Set(profiles.map(profile => profile.family)), new Set(['SSC', 'RAILWAY', 'CAPF']));
  assert.ok(profiles.every(profile => profile.profileVersion === 1));
  assert.ok(profiles.every(profile => profile.sourceUrl && profile.sourceStatus));
  assert.equal(getDelhiPoliceHcmProfile('DELHI_POLICE_HCM_EN').durationSeconds, 600);
  assert.equal(getNativeExamProfile('BHU_JUNIOR_CLERK_EN'), null);
  assert.equal(getNativeExamProfile('BIHAR_JEEVIKA_OFFICE_ASSISTANT_EN'), null);
});

test('SSC CGL 2026 DEST presentation clearly prevents an official qualification claim', () => {
  const rows = getEvaluationPresentation({code:'SSC_CGL_2026_DEST_EN'});
  assert.ok(rows.some(([label,value]) => label === 'Qualification' && value.includes('Practice only')));
});

test('SSC CGL 2026 DEST is practice-only until regional qualifying rules are published', () => {
  const standard = getNativeExamProfile('SSC_CGL_2026_DEST_EN');
  const scribe = getNativeExamProfile('SSC_CGL_2026_DEST_EN_SCRIBE');
  assert.equal(standard.durationSeconds,900);
  assert.equal(standard.targetPassageKeystrokes.min,2000);
  assert.equal(standard.practiceOnly,true);
  assert.match(standard.qualificationStatus,/pending_region_specific/);
  assert.equal(scribe.durationSeconds,1200);
  assert.equal(scribe.scribeAccommodation,true);
  assert.equal(scribe.eligibilityRequired,true);
});

test('SSC CHSL scribe variants enforce separate official compensatory durations', () => {
  for (const [code, duration] of [
    ['SSC_CHSL_2026_LDC_JSA_EN_SCRIBE',900],
    ['SSC_CHSL_2026_LDC_JSA_HI_SCRIBE',900],
    ['SSC_CHSL_2026_DEO_EN_SCRIBE',1200],
    ['SSC_CHSL_2026_DEO_A_EN_SCRIBE',1200]
  ]) {
    const profile = getNativeExamProfile(code);
    assert.equal(profile.durationSeconds,duration);
    assert.equal(profile.scribeAccommodation,true);
    assert.equal(profile.eligibilityRequired,true);
  }
});

test('current SSC CHSL 2026 profiles apply Mangal-only Hindi and official KDPH timings', () => {
  const en = getNativeExamProfile('SSC_CHSL_2026_LDC_JSA_EN');
  const hi = getNativeExamProfile('SSC_CHSL_2026_LDC_JSA_HI');
  const deo = getNativeExamProfile('SSC_CHSL_2026_DEO_EN');
  const deoA = getNativeExamProfile('SSC_CHSL_2026_DEO_A_EN');
  assert.equal(en.durationSeconds,600);
  assert.equal(en.minimumWpm,35);
  assert.equal(en.minimumKeystrokesPerHour,10500);
  assert.equal(en.scribeDurationSeconds,900);
  assert.deepEqual(hi.keyboardOptions,['Mangal']);
  assert.equal(hi.keyboardPolicy.includes('Mangal font only'),true);
  assert.equal(deo.durationSeconds,900);
  assert.equal(deo.minimumKeystrokesPerHour,8000);
  assert.deepEqual(deo.targetPassageKeystrokes,{min:2000,max:2200});
  assert.equal(deoA.minimumKeystrokesPerHour,15000);
  assert.deepEqual(deoA.targetPassageKeystrokes,{min:3700,max:4000});
  const result = evaluateNativeExamTyping({
    analysis:analysis({referenceWords:350,typedWords:350,correctCharacters:1750}),
    typedText:'x'.repeat(1750),durationSeconds:600,profile:en
  });
  assert.equal(result.correctKeystrokesPerHour,10500);
  assert.equal(result.qualified,true);
});

test('SSC CHSL English and Hindi use separate ten-minute speed and category error limits', () => {
  const en = getNativeExamProfile('SSC_CHSL_2025_LDC_JSA_EN');
  const hi = getNativeExamProfile('SSC_CHSL_2025_LDC_JSA_HI');
  assert.equal(en.durationSeconds, 600);
  assert.equal(en.minimumWpm, 35);
  assert.equal(hi.minimumWpm, 30);
  const ur = evaluateNativeExamTyping({
    analysis: analysis({referenceWords:400,typedWords:400,fullMistakes:28}),
    typedText:'word '.repeat(400), durationSeconds:600, profile:en, candidateCategory:'UR'
  });
  const sc = evaluateNativeExamTyping({
    analysis: analysis({referenceWords:400,typedWords:400,fullMistakes:32}),
    typedText:'word '.repeat(400), durationSeconds:600, profile:en, candidateCategory:'SC'
  });
  assert.equal(ur.errorPercentage, 7);
  assert.equal(ur.errorGateMet, true);
  assert.equal(sc.errorPercentage, 8);
  assert.equal(sc.errorGateMet, true);
  assert.equal(ur.speedGateMet, true);
  assert.equal(en.keyboardOptions[0], 'English (US)');
  assert.equal(hi.keyboardPolicy.includes('not stated'), true);
});

test('SSC error engine treats spelling as full and spacing/punctuation as half mistakes', () => {
  const profile = getNativeExamProfile('SSC_CHSL_2025_LDC_JSA_EN');
  const result = evaluateNativeExamTyping({
    analysis: analysis({
      referenceWords:400,typedWords:400,fullMistakes:4,halfMistakes:6,spellingErrors:2
    }),
    typedText:'word '.repeat(400), durationSeconds:600, profile, candidateCategory:'UR'
  });
  // Four full + two spelling-full + four remaining half / 2 = eight weighted mistakes.
  assert.equal(result.errorPercentage, 2);
  assert.equal(result.fullMistakes, 6);
  assert.equal(result.halfMistakes, 4);
});

test('SSC DEO Grade A checks correct key depressions per hour and distinct category limits', () => {
  const profile = getNativeExamProfile('SSC_CHSL_2025_DEO_A_EN');
  const result = evaluateNativeExamTyping({
    analysis: analysis({referenceWords:750,typedWords:750,correctCharacters:3750}),
    typedText:'x'.repeat(3750), durationSeconds:900, profile, candidateCategory:'UR'
  });
  assert.equal(result.correctKeystrokesPerHour, 15000);
  assert.equal(result.speedGateMet, true);
  assert.equal(result.maximumErrorPercentage, 5);
  assert.equal(profile.durationSeconds, 900);
});

test('SSC CHSL 2026 scribe variants use the prescribed compensatory durations', () => {
  const en = getNativeExamProfile('SSC_CHSL_2026_LDC_JSA_EN_SCRIBE');
  const hi = getNativeExamProfile('SSC_CHSL_2026_LDC_JSA_HI_SCRIBE');
  const deo = getNativeExamProfile('SSC_CHSL_2026_DEO_EN_SCRIBE');
  const deoA = getNativeExamProfile('SSC_CHSL_2026_DEO_A_EN_SCRIBE');
  assert.equal(en.durationSeconds,900);
  assert.equal(hi.durationSeconds,900);
  assert.equal(deo.durationSeconds,1200);
  assert.equal(deoA.durationSeconds,1200);
  assert.ok([en,hi,deo,deoA].every(profile => profile.scribeAccommodation && profile.eligibilityRequired));
});

test('SSC standard DEO uses the 8,000 KDPH gate without borrowing Grade A error limits', () => {
  const profile = getNativeExamProfile('SSC_CHSL_2025_DEO_EN');
  const result = evaluateNativeExamTyping({
    analysis:analysis({referenceWords:400,typedWords:400,correctCharacters:2000}),
    typedText:'x'.repeat(2000),durationSeconds:900,profile,candidateCategory:'UR'
  });
  assert.equal(profile.minimumKeystrokesPerHour,8000);
  assert.equal(result.correctKeystrokesPerHour,8000);
  assert.equal(result.qualified,true);
  assert.equal(profile.maximumErrorPercentage,undefined);
});

test('RRB NTPC English and Hindi enforce passage minima, 5 percent relaxation and net speed formula', () => {
  const en = getNativeExamProfile('RRB_NTPC_2024_CBTST_EN');
  const hi = getNativeExamProfile('RRB_NTPC_2024_CBTST_HI');
  assert.equal(validateNativeExamPassage(en.code,'word '.repeat(299),'paragraph').includes('300'),true);
  assert.equal(validateNativeExamPassage(hi.code,'शब्द '.repeat(250),'paragraph'),null);
  const pass = evaluateNativeExamTyping({
    analysis:analysis({referenceWords:300,typedWords:300}),
    typedText:'word '.repeat(300),durationSeconds:600,profile:en
  });
  assert.equal(pass.netWPM,30);
  assert.equal(pass.qualified,true);
  const penalty = evaluateNativeExamTyping({
    analysis:analysis({referenceWords:300,typedWords:300,fullMistakes:20}),
    typedText:'word '.repeat(300),durationSeconds:600,profile:en
  });
  assert.equal(penalty.errorCount,5);
  assert.equal(penalty.netWPM,25);
  assert.equal(penalty.qualified,false);
  const incomplete = evaluateNativeExamTyping({
    analysis:analysis({referenceWords:301,typedWords:300,unattemptedWords:1}),
    typedText:'word '.repeat(300),durationSeconds:600,profile:en
  });
  assert.equal(incomplete.minimumWordsMet,false);
  assert.equal(incomplete.qualified,false);
  assert.equal(hi.minimumNetWpm,25);
  assert.equal(en.warmupSeconds,60);
  assert.equal(en.breakSeconds,60);
  assert.equal(hi.breakSeconds,60);
  assert.match(en.sourceUrl,/052024-CBTST_Instructions/);
  assert.match(en.corrigendumUrl,/Corrigendum-5/);
  const gradEn = getNativeExamProfile('RRB_NTPC_2025_CEN06_CBTST_EN');
  const gradHi = getNativeExamProfile('RRB_NTPC_2025_CEN06_CBTST_HI');
  const ugEn = getNativeExamProfile('RRB_NTPC_2025_CEN07_CBTST_EN');
  const ugHi = getNativeExamProfile('RRB_NTPC_2025_CEN07_CBTST_HI');
  assert.equal(gradEn.minimumNetWpm,30);
  assert.equal(gradHi.minimumNetWpm,25);
  assert.equal(ugEn.minimumNetWpm,30);
  assert.equal(ugHi.minimumNetWpm,25);
  assert.equal(gradEn.recruitmentCycle,'CEN 06/2025 Graduate');
  assert.equal(ugEn.recruitmentCycle,'CEN 07/2025 Undergraduate');
  assert.deepEqual(gradEn.applicablePosts,['Senior Clerk cum Typist','Junior Accounts Assistant cum Typist']);
  assert.deepEqual(ugEn.applicablePosts,['Junior Clerk cum Typist','Accounts Clerk cum Typist']);
  assert.equal(gradEn.breakSeconds,300);
  assert.equal(ugEn.breakSeconds,300);
  assert.equal(gradEn.retypeAllowed,true);
  assert.equal(ugEn.retypeAllowed,true);
  assert.equal(gradEn.practiceOnly,true);
  assert.equal(ugEn.practiceOnly,true);
  assert.equal(gradEn.currentCycleNote.includes('Cycle-specific profile'),true);
  assert.equal(getNativeExamProfile('RRB_NTPC_2025_CBTST_EN').practiceOnly,true);
  assert.equal(en.retypeAllowed,true);
});

test('RRB NTPC CEN 06/2024 undergraduate has its own official five-minute break profile', () => {
  const en = getNativeExamProfile('RRB_NTPC_2024_CBTST_UG_EN');
  const hi = getNativeExamProfile('RRB_NTPC_2024_CBTST_UG_HI');
  assert.equal(en.recruitmentCycle,'CEN 06/2024 Undergraduate');
  assert.equal(en.breakSeconds,300);
  assert.equal(hi.breakSeconds,300);
  assert.equal(en.minimumNetWpm,30);
  assert.equal(hi.minimumNetWpm,25);
  assert.match(en.sourceUrl,/Special%20Instructions%20to%20CBTST/);
});

test('RRB CEN 06/2024 evaluates the minimum word count without requiring the entire passage', () => {
  const profile = getNativeExamProfile('RRB_NTPC_2024_CBTST_UG_EN');
  const result = evaluateNativeExamTyping({
    analysis:analysis({referenceWords:350,typedWords:300,unattemptedWords:50}),
    typedText:'word '.repeat(300),durationSeconds:600,profile
  });
  assert.equal(profile.requireFullPassageCompletion,undefined);
  assert.equal(result.minimumWordsMet,true);
  assert.equal(profile.minimumNetWpm,30);
  assert.equal(profile.errorRelaxationPercentage,5);
  assert.equal(profile.practiceOnly,false);
  assert.equal(result.netWPM,30);
  assert.equal(result.speedGateMet,true);
  assert.equal(result.qualified,true);
});

test('CAPF LDCE uses 35/30 WPM, 10 percent allowance and ten-word excess penalty', () => {
  const en = getNativeExamProfile('CAPF_LDCE_2024_CRPF_HCM_EN');
  const hi = getNativeExamProfile('CAPF_LDCE_2024_BSF_HCM_HI');
  const pass = evaluateNativeExamTyping({
    analysis:analysis({referenceWords:350,typedWords:350}),
    typedText:'word '.repeat(350),durationSeconds:600,profile:en
  });
  assert.equal(pass.netWPM,35);
  assert.equal(pass.qualified,true);
  const fail = evaluateNativeExamTyping({
    analysis:analysis({referenceWords:350,typedWords:350,fullMistakes:40}),
    typedText:'word '.repeat(350),durationSeconds:600,profile:en
  });
  assert.equal(fail.errorCount,40);
  assert.equal(fail.netWPM,30);
  const unfinishedTail = evaluateNativeExamTyping({
    analysis:analysis({referenceWords:400,typedWords:350,unattemptedWords:50}),
    typedText:'word '.repeat(350),durationSeconds:600,profile:en
  });
  assert.equal(unfinishedTail.errorCount,0);
  assert.equal(unfinishedTail.netWPM,35);
  assert.equal(fail.qualified,false);
  assert.equal(hi.minimumWpm,30);
  assert.deepEqual(hi.keyboardOptions,['Mangal InScript']);
  assert.equal(getNativeExamProfile('CAPF_LDCE_2024_SSB_HCM_EN').sourceStatus.includes('zero_ssb'),true);
});

test('CAPF 2024 direct recruitment has separate profiles for the five approved forces and excludes Assam Rifles', () => {
  for (const force of ['BSF','CRPF','ITBP','CISF','SSB']) {
    const en = getNativeExamProfile('CAPF_DIRECT_2024_' + force + '_HCM_EN');
    const hi = getNativeExamProfile('CAPF_DIRECT_2024_' + force + '_HCM_HI');
    assert.equal(en.durationSeconds, 600);
    assert.equal(en.minimumWpm, 35);
    assert.equal(en.errorAllowancePercentage, 5);
    assert.equal(en.excessErrorPenaltyWords, 10);
    assert.equal(en.qualificationStatus, 'qualifying_only_no_skill_test_marks');
    assert.match(en.inputRestrictionsStatus,/simulator defaults only/);
    assert.deepEqual(hi.keyboardOptions, ['Mangal']);
    assert.equal(hi.minimumWpm, 30);
  }
  assert.equal(getNativeExamProfile('CAPF_DIRECT_2024_AR_HAV_CLERK_EN'), null);
  assert.equal(getNativeExamProfile('CAPF_DIRECT_2024_AR_HAV_CLERK_HI'), null);
  const result = evaluateNativeExamTyping({
    analysis: analysis({referenceWords:400,typedWords:400,fullMistakes:24}),
    typedText:'word '.repeat(400),durationSeconds:600,
    profile:getNativeExamProfile('CAPF_DIRECT_2024_BSF_HCM_EN')
  });
  assert.equal(result.errorCount, 24);
  assert.equal(result.netWPM, 36);
  assert.equal(result.qualified, true);
});

test('CRPF 2023 direct profile never displays an invented official duration or qualification', () => {
  const rows = getEvaluationPresentation({code:'CAPF_DIRECT_2023_CRPF_HCM_EN'});
  assert.ok(rows.some(([label,value]) => label === 'Duration' && value.includes('Not verified')));
  assert.ok(rows.some(([label,value]) => label === 'Qualification' && value.includes('Practice only')));
});

test('CRPF direct recruitment remains distinct from the CAPF LDCE cycle', () => {
  const directEn = getNativeExamProfile('CAPF_DIRECT_2023_CRPF_HCM_EN');
  const directHi = getNativeExamProfile('CAPF_DIRECT_2023_CRPF_HCM_HI');
  const ldceEn = getNativeExamProfile('CAPF_LDCE_2024_CRPF_HCM_EN');
  assert.equal(directEn.errorAllowancePercentage,5);
  assert.equal(directEn.durationSeconds,null);
  assert.equal(directEn.practiceOnly,true);
  assert.equal(directHi.errorAllowancePercentage,5);
  assert.equal(directHi.defaultKeyboard,'Remington GAIL');
  assert.equal(ldceEn.errorAllowancePercentage,10);
  assert.equal(ldceEn.durationSeconds,600);
  assert.notEqual(directEn.sourceUrl,ldceEn.sourceUrl);
});

test('CAPF LDCE SSB profiles are inactive because the 2024 notice listed zero HCM vacancies', async () => {
  const migration = await readFile(new URL('../migrations/0024_native_ready_exam_profiles.sql', import.meta.url), 'utf8');
  assert.match(migration, /UPDATE examinations SET status = 'inactive' WHERE code IN \('CAPF_LDCE_2024_SSB_HCM_EN', 'CAPF_LDCE_2024_SSB_HCM_HI'\)/);
});

test('combined RRB NTPC 2025 aliases are deactivated in favor of separate CEN profiles', async () => {
  const { readFile } = await import('node:fs/promises');
  const migration = await readFile(new URL('../migrations/0024_native_ready_exam_profiles.sql', import.meta.url), 'utf8');
  assert.match(migration, /UPDATE examinations SET status = 'inactive' WHERE code IN \('RRB_NTPC_2025_CBTST_EN', 'RRB_NTPC_2025_CBTST_HI'\)/);
});

test('all active native codes are seeded by the additive D1 migration', async () => {
  const migration = await readFile(new URL('../migrations/0024_native_ready_exam_profiles.sql', import.meta.url), 'utf8');
  for (const code of Object.keys(NATIVE_EXAM_PROFILES)) assert.ok(migration.includes(code), code);
  assert.doesNotMatch(migration, /\b(DROP|TRUNCATE|DELETE FROM)\b/i);
});

test('profile presentation explains source-backed SSC, Railway and CAPF rules', () => {
  const ssc = getEvaluationPresentation({code:'SSC_CHSL_2025_LDC_JSA_EN'});
  const railway = getEvaluationPresentation({code:'RRB_NTPC_2025_CEN07_CBTST_HI'});
  const capf = getEvaluationPresentation({code:'CAPF_LDCE_2024_CRPF_HCM_EN'});
  assert.ok(ssc.some(([label,value]) => label === 'Minimum speed' && value.includes('35 WPM')));
  assert.ok(ssc.some(([label,value]) => label === 'Error allowance' && value.includes('UR 7%')));
  assert.ok(railway.some(([label,value]) => label === 'Error relaxation' && value.includes('5%')));
  assert.ok(railway.some(([label,value]) => label === 'Retyping' && value.includes('same 10-minute timer')));
  assert.ok(capf.some(([label,value]) => label === 'Penalty' && value.includes('10 words')));
});

test('Delhi Police HCM links the 2025 notice but keeps simulator scoring provisional', () => {
  assert.equal(getDelhiPoliceHcmProfile('DELHI_POLICE_HCM_EN').sourceStatus,'official_2025_notice_scoring_verified_simulator_controls_provisional');
  assert.equal(getDelhiPoliceHcmProfile('DELHI_POLICE_HCM_EN').scoringStatus,'official_2025_notice_verified');
  assert.equal(getDelhiPoliceHcmProfile('DELHI_POLICE_HCM_HI').sourceStatus,'official_2025_notice_scoring_verified_simulator_controls_provisional');
});

test('RRB retyping is available within one session and included in server-side scoring', async () => {
  const engine = await readFile(new URL('../src/components/typing-test-engine.js', import.meta.url), 'utf8');
  const api = await readFile(new URL('../src/index.js', import.meta.url), 'utf8');
  assert.match(engine, /Retype passage from beginning/);
  assert.match(engine, /runRrbPreTestSequence/);
  assert.match(engine, /warmupSeconds/);
  assert.match(engine, /breakSeconds/);
  assert.match(engine, /state\.completedPasses\.push/);
  assert.match(engine, /getScoringTranscript/);
  assert.match(api, /retypePasses/);
  assert.match(api, /Array\(retypePasses \+ 1\)\.fill\(source\)/);
});

test('native timed session policy reads exact durations from each profile', () => {
  const ssc = resolveTimedSessionPolicy({exam:{code:'SSC_CHSL_2025_LDC_JSA_EN'},attemptMode:'exam'});
  const rrb = resolveTimedSessionPolicy({exam:{code:'RRB_NTPC_2024_CBTST_UG_HI'},attemptMode:'exam'});
  const currentRrb = resolveTimedSessionPolicy({exam:{code:'RRB_NTPC_2025_CEN07_CBTST_HI'},attemptMode:'exam'});
  const capf = resolveTimedSessionPolicy({exam:{code:'CAPF_LDCE_2024_CISF_HCM_EN'},attemptMode:'exam'});
  assert.equal(ssc.durationSeconds,600);
  assert.equal(rrb.durationSeconds,600);
  assert.equal(currentRrb.isTimed,false);
  assert.equal(currentRrb.attemptMode,'practice');
  assert.equal(capf.durationSeconds,600);
});


test('AR Typing Platform profile catalogue is retired from the public and admin application', async () => {
  const api = await readFile(new URL('../src/index.js', import.meta.url), 'utf8');
  const auth = await readFile(new URL('../src/middleware/auth.js', import.meta.url), 'utf8');
  const migration = await readFile(new URL('../migrations/0024_native_ready_exam_profiles.sql', import.meta.url), 'utf8');
  assert.doesNotMatch(api, /registerArExamProfileRoutes|\/exam-profiles\/:slug|admin\/exam-profile-configuration/);
  assert.doesNotMatch(auth, /api\/admin\/ar-exam-profiles/);
  assert.match(migration, /UPDATE exam_popular_groups SET is_active = 0 WHERE source_platform = 'AR Typing Platform'/);
});


test('simple exam admin editor reads and saves dedicated profile rules as JSON', async () => {
  const html = await readFile(new URL('../admin-exams.html', import.meta.url), 'utf8');
  const controller = await readFile(new URL('../src/components/admin-exams.js', import.meta.url), 'utf8');
  const studentProfiles = await readFile(new URL('../admin-exam-profiles.html', import.meta.url), 'utf8');
  assert.match(html, /id="exam-profile-configuration"/);
  assert.match(controller, /profileConfiguration/);
  assert.match(controller, /prettyProfileConfiguration/);
  assert.match(studentProfiles, /href="\/admin\/exams">Manage examination rules/);
  assert.doesNotMatch(studentProfiles, /admin\/exam-profile-configuration/);
});


test('public and admin APIs expose only the approved individual exam profile catalogue', async () => {
  const api = await readFile(new URL('../src/index.js', import.meta.url), 'utf8');
  assert.match(api, /const isApprovedExamProfileCode = code => Boolean/);
  assert.match(api, /filter\(exam => isApprovedExamProfileCode\(exam\.code\)\)/);
  assert.match(api, /Only approved SSC, Delhi Police, Railway and CAPF exam profiles can be created/);
  assert.match(api, /Only approved SSC, Delhi Police, Railway and CAPF exam profiles can be configured or activated/);
  assert.match(api, /profile\.exam_status === 'active' && isApprovedExamProfileCode\(profile\.exam_code\)/);
  assert.match(api, /if \(!exam \|\| !isApprovedExamProfileCode\(exam\.code\)\) return c\.json\(\{ error: 'Active approved examination not found\.'/);
  assert.match(api, /if \(!profile \|\| !isApprovedExamProfileCode\(profile\.exam_code\)\) return c\.json\(\{ error: 'Active approved examination profile not found\.'/);
  assert.match(api, /if \(!currentSession \|\| !isApprovedExamProfileCode\(currentSession\.code\)\)/);
});
