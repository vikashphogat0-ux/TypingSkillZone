import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { analyzeTyping } from '../src/typing-evaluator.js';
import {
  DELHI_POLICE_HCM_PROFILES,
  countDelhiPoliceHcmWords,
  evaluateDelhiPoliceHcmTyping,
  getDelhiPoliceHcmProfile,
  validateDelhiPoliceHcmPassage
} from '../src/delhi-police-hcm-config.js';
import { getPracticeInputPolicy, getEvaluationPresentation } from '../src/practice-profile-policy.js';

const english = getDelhiPoliceHcmProfile('DELHI_POLICE_HCM_EN');
const hindi = getDelhiPoliceHcmProfile('DELHI_POLICE_HCM_HI');

function textForKeystrokes(wordCount, targetKeystrokes) {
  const letters = targetKeystrokes - (wordCount - 1);
  assert.ok(letters >= wordCount);
  const base = Math.floor(letters / wordCount);
  const remainder = letters % wordCount;
  return Array.from({ length: wordCount }, (_, index) => 'a'.repeat(base + (index < remainder ? 1 : 0))).join(' ');
}

function evaluate(code, typed, expected) {
  const profile = getDelhiPoliceHcmProfile(code);
  return evaluateDelhiPoliceHcmTyping({
    analysis: analyzeTyping(expected, typed),
    typedText: typed,
    durationSeconds: 600,
    profile
  });
}

test('both Delhi Police HCM language profiles have the exact ten-minute user-supplied rules', () => {
  assert.equal(english.durationSeconds, 600);
  assert.equal(english.minimumNetWpm, 30);
  assert.equal(english.minimumWords, 400);
  assert.equal(english.minimumKeystrokes, 2000);
  assert.equal(hindi.durationSeconds, 600);
  assert.equal(hindi.minimumNetWpm, 25);
  assert.equal(hindi.minimumWords, 350);
  assert.equal(hindi.minimumKeystrokes, 1750);
  assert.equal(english.backspaceAllowed, true);
  assert.equal(hindi.backspaceAllowed, true);
  assert.equal(english.retypeAllowed, true);
  assert.equal(hindi.retypeAllowed, true);
  assert.equal(english.deleteAllowed, false);
  assert.equal(english.arrowKeysAllowed, false);
});

test('gross WPM uses total typed keystrokes divided by five and ten minutes', () => {
  const expected = textForKeystrokes(400, 2000);
  const result = evaluate('DELHI_POLICE_HCM_EN', expected, expected);
  assert.equal(result.typedKeystrokes, 2000);
  assert.equal(result.grossWPM, 40);
  assert.equal(result.netWPM, 40);
});

test('English marks slabs match every supplied boundary', () => {
  const expected = textForKeystrokes(400, 2000);
  const cases = [[29,0,false],[30,10,true],[31,12,true],[35,12,true],[36,15,true],[40,15,true],[41,18,true],[45,18,true],[46,21,true],[50,21,true],[51,25,true]];
  for (const [speed, marks, qualified] of cases) {
    const typed = textForKeystrokes(400, speed * 50);
    const result = evaluate('DELHI_POLICE_HCM_EN', typed, typed);
    assert.equal(result.grossWPM, speed, 'gross WPM ' + speed);
    assert.equal(result.marksObtained, marks, 'gross WPM ' + speed);
    assert.equal(result.qualified, qualified, 'gross WPM ' + speed);
  }
});

test('Hindi marks slabs match every supplied boundary', () => {
  const cases = [[24,0,false],[25,10,true],[26,12,true],[30,12,true],[31,15,true],[35,15,true],[36,18,true],[40,18,true],[41,21,true],[45,21,true],[46,25,true]];
  for (const [speed, marks, qualified] of cases) {
    const typed = textForKeystrokes(350, speed * 50);
    const result = evaluate('DELHI_POLICE_HCM_HI', typed, typed);
    assert.equal(result.grossWPM, speed, 'gross WPM ' + speed);
    assert.equal(result.marksObtained, marks, 'gross WPM ' + speed);
    assert.equal(result.qualified, qualified, 'gross WPM ' + speed);
  }
});

test('one affected whole-word mistake deducts exactly one WPM', () => {
  const expected = textForKeystrokes(400, 2000);
  const words = expected.split(' ');
  words[100] = 'z'.repeat(words[100].length);
  const result = evaluate('DELHI_POLICE_HCM_EN', words.join(' '), expected);
  assert.equal(result.grossWPM, 40);
  assert.equal(result.errorCount, 1);
  assert.equal(result.fullMistakes,1);
  assert.equal(result.halfMistakes,0);
  assert.equal(result.netWPM, 39);
  assert.equal(result.marksObtained, 15);
  assert.equal(result.qualified, true);
});

test('ten whole-word mistakes deduct ten WPM, not one-tenth WPM each', () => {
  const expected = textForKeystrokes(400, 2000);
  const words = expected.split(' ');
  for (let index = 100; index < 110; index++) words[index] = 'z'.repeat(words[index].length);
  const result = evaluate('DELHI_POLICE_HCM_EN', words.join(' '), expected);
  assert.equal(result.grossWPM, 40);
  assert.equal(result.errorCount, 10);
  assert.equal(result.netWPM, 30);
  assert.equal(result.marksObtained, 10);
});

test('qualification uses net WPM; below the language threshold yields zero marks', () => {
  const englishText = textForKeystrokes(400, 29 * 50);
  const englishResult = evaluate('DELHI_POLICE_HCM_EN', englishText, englishText);
  assert.equal(englishResult.qualified, false);
  assert.equal(englishResult.marksObtained, 0);
  const hindiText = textForKeystrokes(350, 24 * 50);
  const hindiResult = evaluate('DELHI_POLICE_HCM_HI', hindiText, hindiText);
  assert.equal(hindiResult.qualified, false);
  assert.equal(hindiResult.marksObtained, 0);
});

test('passage gate enforces both language-specific minimum words and keystrokes', () => {
  assert.equal(countDelhiPoliceHcmWords('one two three'), 3);
  assert.match(validateDelhiPoliceHcmPassage('DELHI_POLICE_HCM_EN', textForKeystrokes(399, 2000)), /at least 400 words/);
  assert.match(validateDelhiPoliceHcmPassage('DELHI_POLICE_HCM_EN', textForKeystrokes(400, 1999)), /at least 2,000 keystrokes/);
  assert.equal(validateDelhiPoliceHcmPassage('DELHI_POLICE_HCM_EN', textForKeystrokes(400, 2000)), null);
  assert.match(validateDelhiPoliceHcmPassage('DELHI_POLICE_HCM_HI', textForKeystrokes(349, 1750)), /at least 350 words/);
  assert.match(validateDelhiPoliceHcmPassage('DELHI_POLICE_HCM_HI', textForKeystrokes(350, 1749)), /at least 1,750 keystrokes/);
  assert.equal(validateDelhiPoliceHcmPassage('DELHI_POLICE_HCM_HI', textForKeystrokes(350, 1750)), null);
});

test('timed input policy is fixed to paper-to-screen', () => {
  const policy = getPracticeInputPolicy({code:'DELHI_POLICE_HCM_EN',input_mode:'screen-to-screen'});
  assert.equal(policy.examMode,'paper-to-screen');
  assert.deepEqual(policy.allowedModes,['paper-to-screen']);
  assert.equal(policy.userMayChoose,false);
});

test('D1 numeric and string boolean values preserve the enabled Delhi HCM retyping rule', () => {
  for (const storedValue of [1, '1', true]) {
    const profile = getDelhiPoliceHcmProfile({
      code: 'DELHI_POLICE_HCM_EN',
      profile_configuration: { delhi_police_hcm_config: { retypeAllowed: storedValue } }
    });
    assert.equal(profile.retypeAllowed, true);
    assert.equal(profile.configurationValid, true);
    assert.deepEqual(profile.configurationErrors, []);
  }
});

test('profile rejects invalid duration, minimum speed, passage size and editing policy overrides', () => {
  const invalid = getDelhiPoliceHcmProfile({
    code:'DELHI_POLICE_HCM_EN',
    profile_configuration:{delhi_police_hcm_config:{durationSeconds:300,minimumNetWpm:15,minimumWords:300,minimumKeystrokes:1000,backspaceAllowed:false,retypeAllowed:false}}
  });
  assert.equal(invalid.configurationValid,false);
  assert.ok(invalid.configurationErrors.length>=6);
  assert.ok(invalid.configurationErrors.some(message=>message.includes('duration')));
  assert.ok(invalid.configurationErrors.some(message=>message.includes('net-WPM')));
  assert.ok(invalid.configurationErrors.some(message=>message.includes('word count')));
  assert.ok(invalid.configurationErrors.some(message=>message.includes('keystroke count')));
  assert.ok(invalid.configurationErrors.some(message=>message.includes('Backspace')));
  assert.equal(invalid.retypeAllowed,false);
  assert.ok(invalid.configurationErrors.some(message=>message.includes('Retyping')),'retyping must remain enabled under the supplied HCM simulator rules');
});

test('Hindi profile exposes the exact supplied keyboard choices without inventing an English layout', () => {
  assert.deepEqual(hindi.keyboardOptions, ['Mangal Inscript', 'Remington GAIL', 'Kruti Dev 010']);
  assert.deepEqual(english.keyboardOptions, []);
  assert.deepEqual(hindi.fontFamilyOptions,['mangal']);
  assert.equal(hindi.defaultFontFamily,'mangal');
  assert.equal(hindi.fontFamilyLocked,true);
  assert.deepEqual(english.fontFamilyOptions,['times-new-roman','arial','ibm-plex-mono','courier-new']);
  assert.equal(english.defaultFontFamily,'times-new-roman');
  assert.equal(english.fontFamilyLocked,false);
  const rows = getEvaluationPresentation({code:'DELHI_POLICE_HCM_HI'});
  assert.ok(rows.some(([label,value])=>label==='Keyboard options'&&value.includes('Mangal Inscript')&&value.includes('Kruti Dev 010')));
  assert.ok(rows.some(([label,value])=>label==='Passage font'&&value.toLowerCase().includes('mangal')));
});

test('capitalization, punctuation, spelling, omissions, insertions and spacing count as whole-word mistakes', () => {
  const expected = textForKeystrokes(400, 2000);
  const words = expected.split(' ');
  words[10] = 'z'.repeat(words[10].length);
  words[20] = words[20] + '!';
  words[30] = words[30].toUpperCase();
  words[40] = words[40] + words[41];
  const analysis = analyzeTyping(expected, words.join(' '));
  assert.ok(analysis.summary.wordErrorCount >= 4);
  const result = evaluateDelhiPoliceHcmTyping({
    analysis,
    typedText: words.join(' '),
    durationSeconds: 600,
    profile: english
  });
  assert.equal(result.errorCount, analysis.summary.wordErrorCount);
  assert.equal(result.netWPM, Math.max(0, result.grossWPM - result.errorCount));
});

test('Delhi Police HCM retyping configuration is wired to the timed simulator controls', async () => {
  const engine = await readFile(new URL('../src/components/typing-test-engine.js', import.meta.url), 'utf8');
  assert.equal(english.retypeAllowed, true);
  assert.match(engine, /retypeAllowed:nativeExamProfile\?\.retypeAllowed===true\|\|delhiPoliceHcmProfile\?\.retypeAllowed===true/);
  assert.match(engine, /testConfig\?\.retypeAllowed/);
});

test('Delhi Police HCM administrator overrides cannot replace official scoring policy or provenance',()=>{const p=getDelhiPoliceHcmProfile({code:'DELHI_POLICE_HCM_EN',profile_configuration:{delhi_police_hcm_config:{code:'FAKE',language:'Hindi',durationSeconds:1,minimumNetWpm:0,minimumWords:1,minimumKeystrokes:1,maximumMarks:999,minimumMarks:0,evaluationMode:'character',errorPenaltyWpm:0,scoringStrategy:'fake',scoringPolicyId:'fake',sourceUrl:'https://invalid.example',sourceStatus:'fake',scoringStatus:'fake'}}});const b=DELHI_POLICE_HCM_PROFILES.DELHI_POLICE_HCM_EN;for(const k of ['code','language','scoringStrategy','scoringPolicyId','sourceUrl','sourceStatus','scoringStatus'])assert.deepEqual(p[k],b[k]);assert.equal(p.durationSeconds,1);assert.equal(p.minimumNetWpm,0);assert.equal(p.minimumWords,1);assert.equal(p.minimumKeystrokes,1);assert.equal(p.configurationValid,false);});


test('Delhi Police HCM allows early retyping but keeps the timed assessment fixed at ten minutes', async () => {
  const profile=getDelhiPoliceHcmProfile('DELHI_POLICE_HCM_EN');
  assert.equal(profile.retypeAllowed,true);
  assert.equal(profile.allowEarlySubmission,undefined);
  const api=await readFile(new URL('../src/index.js',import.meta.url),'utf8');
  assert.match(api,/evaluateDelhiPoliceHcmTyping\(\{ analysis, typedText: transcript, durationSeconds: delhiPoliceHcmProfile\.durationSeconds, profile: delhiPoliceHcmProfile \}\)/);
});
