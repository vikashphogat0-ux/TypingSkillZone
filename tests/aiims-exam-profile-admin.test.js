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
test('AIIMS simulator carries the selected student keyboard identity with an exam fallback and read-only display', async () => {
  const engine = await read('src/components/typing-test-engine.js');
  const html = await read('test.html');
  assert.match(engine, /keyboardLayout:String\(passage\.profile_keyboard\|\|passage\.exam_keyboard\|\|''\)\.trim\(\)/);
  assert.match(engine, /testConfig\.keyboardLayout\|\|'Not specified'/);
  assert.match(html, /<dt>Keyboard layout<\/dt><dd>Not specified<\/dd>/);
  assert.match(engine, /profile_keyboard/);
  assert.match(engine, /exam_keyboard/);
});

test('AIIMS simulator blocks a selected keyboard that is not allowed by the profile', async () => {
  const engine = await read('src/components/typing-test-engine.js');
  const config = await read('src/aiims-cre-config.js');
  assert.match(config, /export function isAiimsCreKeyboardAllowed/);
  assert.match(engine, /isAiimsCreKeyboardAllowed\(aiimsCreProfile,selectedKeyboard\)/);
  assert.match(engine, /The selected student keyboard/);
  assert.match(engine, /Select '\+permitted\+' in your examination profile/);
});
test('passage detail API returns the examination keyboard for the documented fallback', async () => {
  const api = await read('src/index.js');
  assert.match(api, /sp\.keyboard AS profile_keyboard, e\.keyboard AS exam_keyboard/);
});
test('student profile ensure defaults to the first keyboard permitted by its AIIMS variant', async () => {
  const api = await read('src/index.js');
  assert.match(api, /SELECT id, code, language, keyboard, profile_configuration FROM examinations/);
  assert.match(api, /const aiimsConfig = getAiimsCreProfile\(exam\)/);
  assert.match(api, /const defaultKeyboard = aiimsConfig\?\.keyboardOptions\?\.\[0\] \|\| exam\.keyboard/);
  assert.match(api, /exam\.language, defaultKeyboard/);
});

test('AIIMS student keyboard update is authenticated, owner-scoped, active-profile-only and allow-list validated', async () => {
  const api = await read('src/index.js');
  assert.match(api, /app.use\('\/api\/student\/\*', authMiddleware\)/);
  assert.match(api, /app.patch\('\/api\/student\/profiles\/:profileId\/keyboard'/);
  assert.match(api, /sp\.user_id = \?/);
  assert.match(api, /sp\.status = 'active' AND e\.status = 'active'/);
  assert.match(api, /isAiimsCreKeyboardAllowed\(aiimsConfig, c\.req\.valid\('json'\)\.keyboard\)/);
  assert.match(api, /UPDATE student_profiles SET keyboard = \?, updated_at/);
});

test('AIIMS Hindi passage page renders only configured keyboard choices and persists selection', async () => {
  const page = await read('src/components/passages.js');
  const html = await read('passages.html');
  assert.match(html, /id="aiims-keyboard-setting"/);
  assert.match(page, /aiims\?\.keyboard_options/);
  assert.match(page, /item\.value=option;item\.textContent=option/);
  assert.match(page, /\/api\/student\/profiles\/.*\/keyboard/);
  assert.match(page, /profile=result\.profile/);
  assert.match(page, /profile\.keyboard\|\|exam\.keyboard/);
});

test('AIIMS ensure repairs an existing profile only when its keyboard is no longer permitted', async () => {
  const api = await read('src/index.js');
  assert.match(api, /else if \(aiimsConfig\?\.keyboardOptions\?\.length && !isAiimsCreKeyboardAllowed\(aiimsConfig, profile\.keyboard\)\)/);
  assert.match(api, /SET keyboard = \?, updated_at = datetime\('now'\) WHERE id = \? AND user_id = \? AND status = 'active'/);
});

test('generic student profile creation validates AIIMS keyboard options instead of the base exam keyboard', async () => {
  const api = await read('src/index.js');
  const endpoint = api.slice(api.indexOf("app.post('/api/student/profiles',"), api.indexOf("app.post('/api/practice/sessions',"));
  assert.match(endpoint, /SELECT id, code, language, keyboard, profile_configuration FROM examinations/);
  assert.match(endpoint, /const aiimsConfig = getAiimsCreProfile\(exam\)/);
  assert.match(endpoint, /isAiimsCreKeyboardAllowed\(aiimsConfig, data\.keyboard\)/);
  assert.match(endpoint, /String\(exam\.keyboard\)\.toLowerCase\(\) === data\.keyboard\.toLowerCase\(\)/);
});

test('AIIMS keyboard update treats zero-row writes and missing active-profile reloads as failures', async () => {
  const api = await read('src/index.js');
  const endpoint = api.slice(api.indexOf("app.patch('/api/student/profiles/:profileId/keyboard'"), api.indexOf("app.post('/api/student/profiles',"));
  assert.match(endpoint, /const updated = await db\.prepare\([\s\S]*?\)\.bind\(keyboard, profileId, userId\)\.run\(\)/);
  assert.match(endpoint, /if \(updated\.meta\?\.changes !== 1\)/);
  assert.match(endpoint, /SELECT \* FROM student_profiles WHERE id = \? AND user_id = \? AND status = 'active'/);
  assert.match(endpoint, /if \(!updatedProfile\)/);
  assert.match(endpoint, /return c\.json\(\{ success: true, profile: updatedProfile \}\)/);
});
