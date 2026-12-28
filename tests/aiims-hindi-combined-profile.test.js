import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { getAiimsCreProfile } from '../src/aiims-cre-config.js';

test('AIIMS CRE Hindi defaults to Mangal and keeps Kruti Dev branch-restricted', () => {
  const profile=getAiimsCreProfile('AIIMS_CRE_LDC_UDC_JAA_SAA_HI');
  assert.equal(profile.durationSeconds,900);
  assert.equal(profile.minimumKeystrokes,2250);
  assert.equal(profile.minimumNetWpm,30);
  assert.deepEqual(profile.keyboardOptions,['Mangal Inscript']);
  assert.deepEqual(profile.branchRestrictedKeyboardOptions,['Kruti Dev 010 (branch-permitted only)']);
  assert.deepEqual(profile.branchPermittedKeyboardOptions,[]);
});

test('AIIMS CRE Hindi exposes Kruti Dev only when explicit branch permission is stored', () => {
  const profile=getAiimsCreProfile('AIIMS_CRE_LDC_UDC_JAA_SAA_HI');
  assert.deepEqual(profile.keyboardOptions,['Mangal Inscript']);
  const permitted=getAiimsCreProfile({code:'AIIMS_CRE_LDC_UDC_JAA_SAA_HI',profile_configuration:{aiims_cre_config:{branchPermittedKeyboardOptions:['Kruti Dev 010 (branch-permitted only)']}}});
  assert.deepEqual(permitted.keyboardOptions,['Mangal Inscript','Kruti Dev 010 (branch-permitted only)']);
  assert.equal(getAiimsCreProfile('AIIMS_CRE_LDC_UDC_JAA_SAA_HI_MANGAL'),null);
  assert.equal(getAiimsCreProfile('AIIMS_CRE_LDC_UDC_JAA_SAA_HI_KRUTI'),null);
});

test('AIIMS Hindi keyboard migration keeps Kruti Dev branch-gated in one combined profile', async () => {
  const migration=await readFile(new URL('../migrations/0040_aiims_hindi_keyboard_branch_gate.sql',import.meta.url),'utf8');
  assert.match(migration,/AIIMS_CRE_LDC_UDC_JAA_SAA_HI/);
  assert.match(migration,/keyboardOptions/);
  assert.match(migration,/branchRestrictedKeyboardOptions/);
  assert.match(migration,/branchPermittedKeyboardOptions/);
  assert.match(migration,/WHERE status = 'active'/);
  assert.doesNotMatch(migration,/DROP|TRUNCATE|DELETE FROM/i);
});


test('AIIMS Hindi keyboard defaults are applied by the automatic profile workflow without exposing manual profile controls', async () => {
  const practice=await readFile(new URL('../src/components/practice.js',import.meta.url),'utf8');
  const markup=await readFile(new URL('../practice.html',import.meta.url),'utf8');
  const api=await readFile(new URL('../src/index.js',import.meta.url),'utf8');
  const passages=await readFile(new URL('../src/components/passages.js',import.meta.url),'utf8');
  assert.doesNotMatch(markup,/profile-keyboard|profile-exam|add-profile-form/);
  assert.doesNotMatch(practice,/getAiimsCreProfile|getDelhiPoliceHcmProfile|getNativeExamProfile|branchPermittedOnly/);
  assert.match(passages,/\/api\/student\/profiles\/ensure/);
  assert.match(api,/aiimsConfig\?\.keyboardOptions\?\.\[0\]/);
  assert.match(api,/if \(defaultKeyboard\.toLowerCase\(\) === 'kruti dev 010'\)/);
  assert.match(api,/data\.krutiDevBranchPermitted !== true/);
  assert.match(api,/relevant exam branch or authority permits it/);
});
test('AIIMS Hindi selected keyboard is carried into passage and test screens', async () => {
  const passages=await readFile(new URL('../src/components/passages.js',import.meta.url),'utf8');
  const engine=await readFile(new URL('../src/components/typing-test-engine.js',import.meta.url),'utf8');
  const markup=await readFile(new URL('../test.html',import.meta.url),'utf8');
  const api=await readFile(new URL('../src/index.js',import.meta.url),'utf8');
  assert.match(api,/sp\.keyboard AS profile_keyboard/);
  assert.match(passages,/profile\.keyboard\|\|exam\.keyboard/);
  assert.match(engine,/passage\.profile_keyboard\|\|passage\.exam_keyboard/);
  assert.match(engine,/testConfig\.keyboardLayout/);
  assert.match(markup,/id=\"test-keyboard-layout\"/);
});
