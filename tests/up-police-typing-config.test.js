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
  assert.equal(getUpPoliceTypingProfile('UP_POLICE_ASI_ACCOUNTANT_HI').targetWords,250);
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

test('UP Police profiles retain 15-minute duration, 85 percent accuracy and approximate passage targets', () => {
  const en=getUpPoliceTypingProfile('UP_POLICE_COMPUTER_OPERATOR_EN');
  const hi=getUpPoliceTypingProfile('UP_POLICE_COMPUTER_OPERATOR_HI');
  assert.equal(en.durationSeconds,900);
  assert.equal(en.accuracyThreshold,85);
  assert.equal(en.targetWords,500);
  assert.equal(hi.targetWords,400);
  assert.equal(en.deleteAllowed,false);
  assert.equal(en.arrowKeysAllowed,false);
  assert.equal(en.pasteDisabled,true);
  assert.match(en.editingControlsStatus,/not specified/);
});

test('UP Police speed uses total typed words while accuracy uses correct words', () => {
  const profile=getUpPoliceTypingProfile('UP_POLICE_COMPUTER_OPERATOR_EN');
  const qualified=evaluateUpPoliceTyping({
    profile,durationSeconds:900,
    analysis:{wordStats:{referenceWords:500,typedWords:480,exactWords:450},summary:{fullMistakes:30,halfMistakes:0}}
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

  const accuracyFail=evaluateUpPoliceTyping({
    profile,durationSeconds:900,
    analysis:{wordStats:{referenceWords:500,typedWords:430,exactWords:420},summary:{fullMistakes:80,halfMistakes:0}}
  });
  assert.equal(accuracyFail.accuracy,84);
  assert.equal(accuracyFail.accuracyGateMet,false);
  assert.equal(accuracyFail.qualified,false);

  const speedFail=evaluateUpPoliceTyping({
    profile,durationSeconds:900,
    analysis:{wordStats:{referenceWords:500,typedWords:440,exactWords:430},summary:{fullMistakes:70,halfMistakes:0}}
  });
  assert.equal(speedFail.accuracyGateMet,true);
  assert.equal(speedFail.speedGateMet,false);
  assert.equal(speedFail.qualified,false);

  const grossSpeedPasses = evaluateUpPoliceTyping({
    profile,durationSeconds:900,
    analysis:{wordStats:{referenceWords:500,typedWords:460,exactWords:430},summary:{fullMistakes:70,halfMistakes:0}}
  });
  assert.equal(grossSpeedPasses.grossWPM,30.67);
  assert.equal(grossSpeedPasses.netWPM,28.67);
  assert.equal(grossSpeedPasses.accuracy,86);
  assert.equal(grossSpeedPasses.speedGateMet,true);
  assert.equal(grossSpeedPasses.accuracyGateMet,true);
  assert.equal(grossSpeedPasses.qualified,true);
});

test('UP Police SI and ASI profiles apply the official full and half mistake rules', () => {
  const profile=getUpPoliceTypingProfile('UP_POLICE_ASI_CLERK_EN');
  const score=evaluateUpPoliceTyping({
    profile,durationSeconds:900,
    analysis:{
      wordStats:{referenceWords:500,typedWords:480,exactWords:460,spellingErrors:1,unattemptedWords:5,omissions:0,extraWords:1},
      summary:{fullMistakes:20,halfMistakes:5}
    }
  });
  assert.equal(profile.scoringStrategy,'up_police_full_half_v1');
  assert.equal(score.fullMistakes,26);
  assert.equal(score.halfMistakes,4);
  assert.equal(score.totalMistakes,28);
  assert.equal(score.correctWords,472);
  assert.equal(score.accuracy,94.4);
  assert.equal(score.grossWPM,32);
  assert.equal(score.speedGateMet,true);
  assert.equal(score.accuracyGateMet,true);
  assert.equal(score.qualified,true);
});

test('UP Police SI Confidential keeps the 80 WPM Hindi shorthand assessment separate from typing', () => {
  const profile=getUpPoliceTypingProfile('UP_POLICE_SI_CONFIDENTIAL_HI');
  assert.deepEqual(profile.separateAssessment,{
    type:'Hindi shorthand',minimumWpm:80,includedInTypingScore:false
  });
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
  assert.match(asiAccountsMigration,/\b250\b/);
  assert.match(asiAccountsMigration,/targetWords'\) = 400/);
  assert.doesNotMatch(asiAccountsMigration,/DROP TABLE|TRUNCATE|DELETE FROM/i);
});

test('UP Police administrator overrides cannot replace profile identity or source provenance',()=>{const base=UP_POLICE_TYPING_PROFILES.UP_POLICE_COMPUTER_OPERATOR_EN;const p=getUpPoliceTypingProfile({code:base.code,profile_configuration:{up_police_typing_config:{code:'FAKE',group:'Fake',posts:['Fake'],language:'Hindi',durationSeconds:1,accuracyThreshold:0,minimumNetWpm:0,targetWords:1,sourceStatus:'fabricated'}}});for(const k of ['code','group','posts','language','sourceStatus'])assert.deepEqual(p[k],base[k]);assert.equal(p.durationSeconds,1);assert.equal(p.accuracyThreshold,0);assert.equal(p.minimumNetWpm,0);assert.equal(p.minimumWpm,0);assert.equal(p.targetWords,1);});
