import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { getAiimsCreProfile } from '../src/aiims-cre-config.js';

test('AIIMS CRE combined Hindi profile preserves Mangal and branch-permitted Kruti choices', () => {
  const profile=getAiimsCreProfile('AIIMS_CRE_LDC_UDC_JAA_SAA_HI');
  assert.equal(profile.durationSeconds,900);
  assert.equal(profile.minimumKeystrokes,2250);
  assert.equal(profile.minimumNetWpm,30);
  assert.deepEqual(profile.keyboardOptions,[
    'Mangal Inscript',
    'Kruti Dev 010 (branch-permitted only)'
  ]);
});

test('AIIMS CRE Hindi remains one exam profile with the branch-gated keyboard choices', () => {
  const profile=getAiimsCreProfile('AIIMS_CRE_LDC_UDC_JAA_SAA_HI');
  assert.deepEqual(profile.keyboardOptions,['Mangal Inscript','Kruti Dev 010 (branch-permitted only)']);
  assert.equal(getAiimsCreProfile('AIIMS_CRE_LDC_UDC_JAA_SAA_HI_MANGAL'),null);
  assert.equal(getAiimsCreProfile('AIIMS_CRE_LDC_UDC_JAA_SAA_HI_KRUTI'),null);
});

test('AIIMS CRE combined Hindi migration stores the combined profile configuration', async () => {
  const migration=await readFile(new URL('../migrations/0022_aiims_cre_hindi_combined_profile.sql',import.meta.url),'utf8');
  assert.match(migration,/INSERT OR IGNORE INTO examinations/i);
  assert.match(migration,/AIIMS_CRE_LDC_UDC_JAA_SAA_HI/);
  assert.match(migration,/\"minimumKeystrokes\":2250/);
  assert.match(migration,/\"minimumNetWpm\":30/);
  assert.match(migration,/\"keyboardOptions\":\[\"Mangal Inscript\",\"Kruti Dev 010 \(branch-permitted only\)\"\]/);
});

test('student profile UI enforces AIIMS keyboard selection and explicit Kruti branch confirmation', async () => {
  const practice=await readFile(new URL('../src/components/practice.js',import.meta.url),'utf8');
  const markup=await readFile(new URL('../practice.html',import.meta.url),'utf8');
  const api=await readFile(new URL('../src/index.js',import.meta.url),'utf8');
  assert.match(markup,/<select id=\"profile-keyboard\"/);
  assert.match(practice,/getAiimsCreProfile/);
  assert.match(practice,/getDelhiPoliceHcmProfile/);
  assert.match(practice,/getNativeExamProfile/);
  assert.match(practice,/branchPermittedOnly/);
  assert.match(markup,/My exam branch or authority permits this keyboard layout/);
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
