import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = path => readFile(new URL('../' + path, import.meta.url), 'utf8');

test('Admin exam profile configuration preserves the five source-profile editors and adds native AIIMS CRE profiles', async () => {
  const html = await read('admin-ar-exam-profiles.html');
  const controller = await read('src/components/admin-ar-exam-profiles.js');
  assert.match(html, /AIIMS CRE · Native examination profiles/);
  assert.match(html, /ar-admin-form/);
  assert.match(html, /aiims-native-form/);
  assert.match(controller, /nativeProfiles = examinations\.filter/);
  assert.match(controller, /AIIMS_CRE_/);
  assert.match(controller, /Edit configuration/);
  assert.match(controller, /AIIMS CRE configuration saved/);
});

test('AIIMS admin editor saves profile-specific JSON through the protected examination API', async () => {
  const controller = await read('src/components/admin-ar-exam-profiles.js');
  const api = await read('src/index.js');
  assert.match(controller, /profileConfiguration: \{ aiims_cre_config: config \}/);
  assert.match(controller, /\/api\/admin\/exams\/.*method: 'PATCH'/);
  assert.match(api, /profileConfiguration: z\.record/);
  assert.match(api, /profile_configuration/);
  assert.match(api, /AIIMS CRE configuration is invalid/);
});

test('additive migration seeds editable AIIMS CRE configuration without replacing existing exam rows', async () => {
  const migration = await read('migrations/0014_editable_exam_profile_configuration.sql');
  for (const code of [
    'AIIMS_CRE_LDC_UDC_JAA_SAA_EN',
    'AIIMS_CRE_LDC_UDC_JAA_SAA_HI_MANGAL',
    'AIIMS_CRE_LDC_UDC_JAA_SAA_HI_KRUTI',
    'AIIMS_CRE_DEO_GRADE_A_EN'
  ]) assert.ok(migration.includes(code));
  assert.match(migration, /ADD COLUMN profile_configuration/);
  assert.doesNotMatch(migration, /\b(DROP|TRUNCATE|DELETE FROM)\b/i);
});

test('Passage Studio and timed typing engine consume stored AIIMS profile settings', async () => {
  const passageStudio = await read('src/components/admin-passages.js');
  const engine = await read('src/components/typing-test-engine.js');
  const api = await read('src/index.js');
  assert.match(passageStudio, /getAiimsCreProfile\(exam\)/);
  assert.match(engine, /getAiimsCreProfile\(passage\)/);
  assert.match(engine, /penaltyStrokesPerMistake:testConfig\.aiimsCreConfig/);
  assert.match(api, /getAiimsCreProfile\(profile\)/);
  assert.match(api, /getAiimsCreProfile\(record\)/);
});
