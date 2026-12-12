import test from 'node:test';
import assert from 'node:assert/strict';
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

function evaluate(code, typed, expected) {
  const profile = getDelhiPoliceHcmProfile(code);
  return evaluateDelhiPoliceHcmTyping({
    analysis: analyzeTyping(expected, typed),
    typedText: typed,
    durationSeconds: 600,
    profile
  });
}

test('both Delhi Police HCM language profiles have the exact ten-minute rules', () => {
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
});

test('English marks slab boundaries are exact', () => {
  const expected = Array.from({length:600},(_,i)=>'word'+i).join(' ');
  const cases = [[299,0,false],[300,10,true],[310,10,true],[311,12,true],[350,12,true],[351,15,true],[400,15,true],[401,18,true],[450,18,true],[451,21,true],[500,21,true],[501,25,true]];
  for (const [typedWords, marks, qualified] of cases) {
    const typed = Array.from({length:typedWords},(_,i)=>'word'+i).join(' ');
    const result = evaluate('DELHI_POLICE_HCM_EN',typed,expected);
    assert.equal(result.marksObtained,marks,'typed words '+typedWords);
    assert.equal(result.qualified,qualified,'typed words '+typedWords);
  }
});

test('Hindi marks slab boundaries are exact', () => {
  const expected = Array.from({length:600},(_,i)=>'शब्द'+i).join(' ');
  const cases = [[249,0,false],[250,10,true],[260,10,true],[261,12,true],[300,12,true],[301,15,true],[350,15,true],[351,18,true],[400,18,true],[401,21,true],[450,21,true],[451,25,true]];
  for (const [typedWords, marks, qualified] of cases) {
    const typed = Array.from({length:typedWords},(_,i)=>'शब्द'+i).join(' ');
    const result = evaluate('DELHI_POLICE_HCM_HI',typed,expected);
    assert.equal(result.marksObtained,marks,'typed words '+typedWords);
    assert.equal(result.qualified,qualified,'typed words '+typedWords);
  }
});

test('one detected whole-word mistake deducts one WPM and no half mistake is applied', () => {
  const expected = Array.from({length:400},(_,i)=>'word'+i).join(' ');
  const typed = expected.replace('word100','wrongword');
  const result = evaluate('DELHI_POLICE_HCM_EN',typed,expected);
  assert.equal(result.grossWPM,40);
  assert.equal(result.errorCount,1);
  assert.equal(result.netWPM,39);
  assert.equal(result.marksObtained,15);
  assert.equal(result.qualified,true);
});

test('qualification uses net WPM; below threshold yields zero marks', () => {
  const englishText = Array.from({length:299},(_,i)=>'word'+i).join(' ');
  const englishResult = evaluate('DELHI_POLICE_HCM_EN',englishText,Array.from({length:400},(_,i)=>'word'+i).join(' '));
  assert.equal(englishResult.qualified,false);
  assert.equal(englishResult.marksObtained,0);
  const hindiText = Array.from({length:249},(_,i)=>'शब्द'+i).join(' ');
  const hindiResult = evaluate('DELHI_POLICE_HCM_HI',hindiText,Array.from({length:350},(_,i)=>'शब्द'+i).join(' '));
  assert.equal(hindiResult.qualified,false);
  assert.equal(hindiResult.marksObtained,0);
});

test('passage gate enforces language-specific minimum word counts', () => {
  assert.equal(countDelhiPoliceHcmWords('one two three'),3);
  assert.match(validateDelhiPoliceHcmPassage('DELHI_POLICE_HCM_EN','word '.repeat(399)),/at least 400 words/);
  assert.equal(validateDelhiPoliceHcmPassage('DELHI_POLICE_HCM_EN','word '.repeat(400)),null);
  assert.match(validateDelhiPoliceHcmPassage('DELHI_POLICE_HCM_HI','शब्द '.repeat(349)),/at least 350 words/);
  assert.equal(validateDelhiPoliceHcmPassage('DELHI_POLICE_HCM_HI','शब्द '.repeat(350)),null);
});

test('timed input policy is fixed to paper-to-screen and examination detail is explicit', () => {
  const policy = getPracticeInputPolicy({code:'DELHI_POLICE_HCM_EN',input_mode:'screen-to-screen'});
  assert.equal(policy.examMode,'paper-to-screen');
  assert.deepEqual(policy.allowedModes,['paper-to-screen']);
  assert.equal(policy.userMayChoose,false);
  const rows = getEvaluationPresentation({code:'DELHI_POLICE_HCM_HI'});
  assert.ok(rows.some(([label,value])=>label==='Input mode'&&value.includes('paper-to-screen')));
  assert.ok(rows.some(([label,value])=>label==='Minimum net speed'&&value.includes('25')));
});

test('profile rejects invalid duration, minimum speed and editing policy overrides', () => {
  const invalid = getDelhiPoliceHcmProfile({
    code:'DELHI_POLICE_HCM_EN',
    profile_configuration:{delhi_police_hcm_config:{durationSeconds:300,minimumNetWpm:15,backspaceAllowed:false,retypeAllowed:false}}
  });
  assert.equal(invalid.configurationValid,false);
  assert.ok(invalid.configurationErrors.length>=4);
});

test('Hindi profile exposes the configured keyboard choices without inventing an English layout', () => {
  assert.deepEqual(hindi.keyboardOptions, ['Mangal Inscript', 'Remington GAIL', 'Kruti Dev']);
  assert.deepEqual(english.keyboardOptions, []);
  const rows = getEvaluationPresentation({code:'DELHI_POLICE_HCM_HI'});
  assert.ok(rows.some(([label,value])=>label==='Keyboard options'&&value.includes('Mangal Inscript')&&value.includes('Kruti Dev')));
});

test('capitalization, punctuation, spelling and spacing each count as one full HCM mistake', () => {
  const expected = Array.from({length:400},(_,i)=>'word'+i);
  const typed = [...expected];
  typed[10] = 'WORD10';
  typed[20] = 'word20!';
  typed[30] = 'wrod30';
  typed[40] = 'word40word41';
  const analysis = analyzeTyping(expected.join(' '), typed.join(' '));
  const result = evaluateDelhiPoliceHcmTyping({
    analysis,
    typedText: typed.join(' '),
    durationSeconds: 600,
    profile: english
  });
  assert.equal(result.errorCount, analysis.summary.wordErrorCount);
  assert.ok(result.errorCount >= 4);
  assert.equal(result.netWPM, Math.max(0, result.grossWPM - result.errorCount));
});
