import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  UP_POLICE_TYPING_PROFILES,
  getUpPoliceTypingProfile,
  validateUpPoliceTypingPassage,
  evaluateUpPoliceTyping
} from '../src/up-police-typing-config.js';

test('UP Police catalogue contains exactly the seven post-language profiles described in the supplied rules', () => {
  assert.equal(Object.keys(UP_POLICE_TYPING_PROFILES).length,7);
  assert.equal(getUpPoliceTypingProfile('UP_POLICE_COMPUTER_OPERATOR_EN').minimumNetWpm,30);
  assert.equal(getUpPoliceTypingProfile('UP_POLICE_COMPUTER_OPERATOR_HI').minimumNetWpm,25);
  assert.equal(getUpPoliceTypingProfile('UP_POLICE_SI_CONFIDENTIAL_EN').minimumNetWpm,30);
  assert.equal(getUpPoliceTypingProfile('UP_POLICE_ASI_CLERK_HI').minimumNetWpm,25);
  assert.equal(getUpPoliceTypingProfile('UP_POLICE_ASI_ACCOUNTANT_HI').minimumNetWpm,15);
  assert.equal(getUpPoliceTypingProfile('UP_POLICE_ASI_ACCOUNTANT_HI').targetWords,null);
  assert.equal(getUpPoliceTypingProfile('UP_POLICE_COMPUTER_OPERATOR_EN').scoringStrategy,'up_police_full_half_v1');
  assert.equal(getUpPoliceTypingProfile('UP_POLICE_ASI_CLERK_EN').practiceOnly,true);
  assert.equal(getUpPoliceTypingProfile('UP_POLICE_ASI_CLERK_EN').scoringStrategy,'up_police_provisional_word_accuracy_v1');
});

test('UP Police Hindi variants require Unicode Inscript and keep the language keyboard locked', () => {
  for(const code of [
    'UP_POLICE_COMPUTER_OPERATOR_HI',
    'UP_POLICE_SI_CONFIDENTIAL_HI',
    'UP_POLICE_ASI_CLERK_HI',
    'UP_POLICE_ASI_ACCOUNTANT_HI'
  ]){
    const profile=getUpPoliceTypingProfile(code);
    assert.deepEqual(profile.keyboardOptions,['Unicode Inscript']);
    assert.equal(profile.defaultKeyboard,'Unicode Inscript');
  }
  assert.equal(validateUpPoliceTypingPassage('UP_POLICE_COMPUTER_OPERATOR_HI','यह हिन्दी परीक्षण है।','normal'),null);
  assert.match(validateUpPoliceTypingPassage('UP_POLICE_COMPUTER_OPERATOR_HI','Only English text','normal'),/Unicode Hindi/);
});

test('UP Police Computer Operator follows the published 15-minute 500/400-word procedure', () => {
  const en=getUpPoliceTypingProfile('UP_POLICE_COMPUTER_OPERATOR_EN');
  const hi=getUpPoliceTypingProfile('UP_POLICE_COMPUTER_OPERATOR_HI');
  assert.equal(en.durationSeconds,900);
  assert.equal(en.durationStatus,'Official procedure: 15 minutes for each language test.');
  assert.equal(en.accuracyThreshold,85);
  assert.equal(en.targetWords,500);
  assert.equal(hi.targetWords,400);
  assert.deepEqual(en.keyboardOptions,['English (US)']);
  assert.equal(en.defaultKeyboard,'English (US)');
  assert.equal(en.interTestIntervalMinutes,10);
  assert.equal(en.backspaceAllowed,false);
  assert.equal(en.deleteAllowed,false);
  assert.equal(en.arrowKeysAllowed,false);
  assert.equal(en.pasteDisabled,true);
  assert.match(en.editingControlsStatus,/not specified/);
});

test('UP Police SI and ASI keep unpublished duration and passage targets provisional', () => {
  for (const code of ['UP_POLICE_SI_CONFIDENTIAL_EN','UP_POLICE_SI_CONFIDENTIAL_HI','UP_POLICE_ASI_CLERK_EN','UP_POLICE_ASI_CLERK_HI','UP_POLICE_ASI_ACCOUNTANT_HI']) {
    const profile=getUpPoliceTypingProfile(code);
    assert.equal(profile.practiceOnly,true,code);
    assert.equal(profile.targetWords,null,code);
    assert.match(profile.durationStatus,/Provisional/);
    assert.match(profile.qualificationStatus,/Practice only/);
    assert.equal(profile.accuracyThreshold,85);
  }
});

test('UP Police Computer Operator applies full mistakes, half mistakes and omissions separately', () => {
  const profile=getUpPoliceTypingProfile('UP_POLICE_COMPUTER_OPERATOR_EN');
  const qualified=evaluateUpPoliceTyping({
    profile,durationSeconds:900,
    analysis:{wordStats:{referenceWords:500,typedWords:480,exactWords:450,unattemptedWords:20,spellingErrors:0},summary:{fullMistakes:30,halfMistakes:0}}
  });
  assert.equal(qualified.grossWPM,32);
  assert.equal(qualified.netWPM,30);
  assert.equal(qualified.minimumWPM,30);
  assert.equal(qualified.accuracy,90);
  assert.equal(qualified.speedGateMet,true);
  assert.equal(qualified.accuracyGateMet,true);
  assert.equal(qualified.qualified,true);
  assert.equal(qualified.errorCount,50);
  assert.equal(qualified.fullMistakes,50);
  assert.equal(qualified.halfMistakes,0);
  assert.equal(qualified.totalMistakes,50);

  const half=evaluateUpPoliceTyping({
    profile,durationSeconds:900,
    analysis:{wordStats:{referenceWords:500,typedWords:480,exactWords:475,unattemptedWords:10,spellingErrors:0},summary:{fullMistakes:15,halfMistakes:10}}
  });
  assert.equal(half.fullMistakes,25);
  assert.equal(half.halfMistakes,10);
  assert.equal(half.totalMistakes,30);
  assert.equal(half.correctWords,470);
  assert.equal(half.accuracy,94);

  const accuracyFail=evaluateUpPoliceTyping({
    profile,durationSeconds:900,
    analysis:{wordStats:{referenceWords:500,typedWords:430,exactWords:420,unattemptedWords:70,spellingErrors:0},summary:{fullMistakes:10,halfMistakes:0}}
  });
  assert.equal(accuracyFail.accuracy,84);
  assert.equal(accuracyFail.accuracyGateMet,false);
  assert.equal(accuracyFail.qualified,false);

  const speedFail=evaluateUpPoliceTyping({
    profile,durationSeconds:900,
    analysis:{wordStats:{referenceWords:500,typedWords:440,exactWords:430,unattemptedWords:60,spellingErrors:0},summary:{fullMistakes:10,halfMistakes:0}}
  });
  assert.equal(speedFail.accuracyGateMet,true);
  assert.equal(speedFail.speedGateMet,false);
  assert.equal(speedFail.qualified,false);

  const grossSpeedPasses = evaluateUpPoliceTyping({
    profile,durationSeconds:900,
    analysis:{wordStats:{referenceWords:500,typedWords:460,exactWords:430,unattemptedWords:40,spellingErrors:0},summary:{fullMistakes:30,halfMistakes:0}}
  });
  assert.equal(grossSpeedPasses.grossWPM,30.67);
  assert.equal(grossSpeedPasses.netWPM,28.67);
  assert.equal(grossSpeedPasses.accuracy,86);
  assert.equal(grossSpeedPasses.speedGateMet,false);
  assert.equal(grossSpeedPasses.requirements.speed.achieved,28.67);
  assert.equal(grossSpeedPasses.accuracyGateMet,true);
  assert.equal(grossSpeedPasses.qualified,false);
});

test('UP Police SI and ASI expose provisional diagnostics without claiming qualification', () => {
  const profile=getUpPoliceTypingProfile('UP_POLICE_ASI_CLERK_EN');
  const score=evaluateUpPoliceTyping({
    profile,durationSeconds:600,
    analysis:{
      wordStats:{referenceWords:500,typedWords:480,exactWords:460,spellingErrors:1,unattemptedWords:5,omissions:0,extraWords:1},
      summary:{fullMistakes:20,halfMistakes:5}
    }
  });
  assert.equal(profile.scoringStrategy,'up_police_provisional_word_accuracy_v1');
  assert.equal(score.grossWPM,48);
  assert.equal(score.accuracy,92);
  assert.equal(score.speedGateMet,true);
  assert.equal(score.accuracyGateMet,true);
  assert.equal(score.practiceOnly,true);
  assert.equal(score.qualified,false);
  assert.match(score.scoringStatus,/Provisional/);
});

test('UP Police SI Confidential keeps the 80 WPM Hindi shorthand assessment separate from typing', () => {
  const profile=getUpPoliceTypingProfile('UP_POLICE_SI_CONFIDENTIAL_HI');
  assert.deepEqual(profile.separateAssessment,{
    type:'Hindi shorthand',minimumWpm:80,includedInTypingScore:false,sequence:'after typing test'
  });
  assert.match(profile.finalSelectionBasis,/Written examination marks/);
});

test('UP Police profile registry, API, test engine and D1 migration are connected', async () => {
  const api=await readFile(new URL('../src/index.js',import.meta.url),'utf8');
  const engine=await readFile(new URL('../src/components/typing-test-engine.js',import.meta.url),'utf8');
  const policy=await readFile(new URL('../src/practice-profile-policy.js',import.meta.url),'utf8');
  const migration=await readFile(new URL('../migrations/0026_document_scoped_exam_profiles.sql',import.meta.url),'utf8');
  const asiAccountsMigration=await readFile(new URL('../migrations/0041_reconcile_up_police_asi_accountant_passage_target.sql',import.meta.url),'utf8');
  assert.match(api,/getUpPoliceTypingProfile\(normalized\)/);
  assert.match(api,/evaluateUpPoliceTyping/);
  assert.match(engine,/getUpPoliceTypingProfile/);
  assert.match(engine,/evaluateUpPoliceTyping/);
  assert.match(policy,/getUpPoliceTypingProfile/);
  assert.match(policy,/upPolice\.minimumWpm \+ ' WPM'/);
  assert.match(engine,/upPoliceProfile\.minimumWpm\+' WPM'/);
  for(const code of Object.keys(UP_POLICE_TYPING_PROFILES)) assert.ok(migration.includes(code),code);
  assert.match(asiAccountsMigration,/UP_POLICE_ASI_ACCOUNTANT_HI/);
  assert.match(asiAccountsMigration,/\$\.up_police_typing_config\.targetWords/);
  assert.match(asiAccountsMigration,/json\('null'\)/);
  assert.match(asiAccountsMigration,/UP_POLICE_ASI_CLERK_EN/);
  assert.match(asiAccountsMigration,/UP_POLICE_SI_CONFIDENTIAL_HI/);
  assert.match(asiAccountsMigration,/up_police_provisional_word_accuracy_v1/);
  assert.doesNotMatch(asiAccountsMigration,/DROP TABLE|TRUNCATE|DELETE FROM/i);
});

test('UP Police unpublished SI and ASI settings cannot be upgraded into official qualification by stored overrides', () => {
  const profile=getUpPoliceTypingProfile({
    code:'UP_POLICE_ASI_ACCOUNTANT_HI',
    profile_configuration:{up_police_typing_config:{
      targetWords:400,
      practiceOnly:false,
      scoringStrategy:'up_police_full_half_v1',
      qualificationStatus:'Qualified'
    }}
  });
  assert.equal(profile.targetWords,null);
  assert.equal(profile.practiceOnly,true);
  assert.equal(profile.scoringStrategy,'up_police_provisional_word_accuracy_v1');
  assert.match(profile.qualificationStatus,/Practice only/);
});

test('UP Police administrator overrides cannot replace profile identity or source provenance',()=>{const base=UP_POLICE_TYPING_PROFILES.UP_POLICE_COMPUTER_OPERATOR_EN;const p=getUpPoliceTypingProfile({code:base.code,profile_configuration:{up_police_typing_config:{code:'FAKE',group:'Fake',posts:['Fake'],language:'Hindi',durationSeconds:1,accuracyThreshold:0,minimumNetWpm:0,targetWords:1,sourceStatus:'fabricated'}}});for(const k of ['code','group','posts','language','sourceStatus'])assert.deepEqual(p[k],base[k]);assert.equal(p.durationSeconds,1);assert.equal(p.accuracyThreshold,0);assert.equal(p.minimumNetWpm,0);assert.equal(p.minimumWpm,0);assert.equal(p.targetWords,500);assert.equal(p.scoringStrategy,'up_police_full_half_v1');assert.equal(p.practiceOnly,true);assert.match(p.durationStatus,/Admin override/);assert.match(p.qualificationStatus,/Practice only/);});

test('UP Police counts capitalization and punctuation together as two half mistakes', () => {
  const profile = getUpPoliceTypingProfile('UP_POLICE_COMPUTER_OPERATOR_EN');
  const score = evaluateUpPoliceTyping({
    profile,
    durationSeconds: 900,
    analysis: {
      summary: { fullMistakes: 0, halfMistakes: 1 },
      wordStats: {
        referenceWords: 100, typedWords: 100, exactWords: 99,
        spellingErrors: 0, unattemptedWords: 0
      },
      rows: [{ status: 'partial', errorType: 'case-and-punctuation', spacingError: null }]
    }
  });
  assert.equal(score.fullMistakes, 0);
  assert.equal(score.halfMistakes, 2);
  assert.equal(score.totalMistakes, 1);
  assert.equal(score.accuracy, 99);
});


test('UP Police runtime resolver rejects and neutralizes language-incompatible keyboard overrides', () => {
  const english = getUpPoliceTypingProfile({
    code: 'UP_POLICE_COMPUTER_OPERATOR_EN',
    profile_configuration: { up_police_typing_config: {
      keyboardOptions: ['Unicode Inscript'],
      defaultKeyboard: 'Unicode Inscript',
      keyboardPolicy: 'Allow arbitrary keyboard',
      keyboardLockedAtStart: false,
      languageChoiceLocked: false
    } }
  });
  assert.deepEqual(english.keyboardOptions, ['English (US)']);
  assert.equal(english.defaultKeyboard, 'English (US)');
  assert.match(english.keyboardPolicy, /English \(US\)/);
  assert.equal(english.keyboardLockedAtStart, true);
  assert.equal(english.languageChoiceLocked, true);
  assert.equal(english.practiceOnly, true);

  const hindi = getUpPoliceTypingProfile({
    code: 'UP_POLICE_ASI_CLERK_HI',
    profile_configuration: { up_police_typing_config: {
      keyboardOptions: ['English (US)'],
      defaultKeyboard: 'English (US)'
    } }
  });
  assert.deepEqual(hindi.keyboardOptions, ['Unicode Inscript']);
  assert.equal(hindi.defaultKeyboard, 'Unicode Inscript');
  assert.equal(hindi.practiceOnly, true);
});

test('UP Police editing-control overrides remain practice-only and can be scored as retypes', () => {
  const overrides = [
    { retypeAllowed: true },
    { backspaceAllowed: true },
    { deleteAllowed: true },
    { arrowKeysAllowed: true },
    { pasteDisabled: false },
    { ctrlAllowed: true }
  ];
  for (const override of overrides) {
    const profile = getUpPoliceTypingProfile({
      code: 'UP_POLICE_COMPUTER_OPERATOR_EN',
      profile_configuration: { up_police_typing_config: override }
    });
    assert.equal(profile.practiceOnly, true, JSON.stringify(override));
    assert.match(profile.qualificationStatus, /Practice only/);
  }
  const base = getUpPoliceTypingProfile('UP_POLICE_COMPUTER_OPERATOR_EN');
  assert.equal(base.retypeAllowed, false);
  assert.equal(base.practiceOnly, false);
});

test('UP Police admin API enforces the exact language-specific keyboard configuration', async () => {
  const api = await readFile(new URL('../src/index.js', import.meta.url), 'utf8');
  assert.match(api, /keyboardOptionsAllowed[\s\S]{0,220}baseProfile\?\.keyboardOptions/);
  assert.match(api, /defaultKeyboardAllowed[\s\S]{0,120}baseProfile\?\.defaultKeyboard/);
  assert.match(api, /Keyboard layouts must match the approved language-specific keyboard for this profile/);
});
