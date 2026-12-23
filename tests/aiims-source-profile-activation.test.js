import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { AIIMS_CRE_PROFILES, getAiimsCreProfile } from '../src/aiims-cre-config.js';

test('AIIMS CRE profiles are native timed configurations for English, Hindi and DEO', () => {
  assert.deepEqual(Object.keys(AIIMS_CRE_PROFILES).sort(),[
    'AIIMS_CRE_DEO_GRADE_A_EN',
    'AIIMS_CRE_LDC_UDC_JAA_SAA_EN',
    'AIIMS_CRE_LDC_UDC_JAA_SAA_HI',
    'AIIMS_CRE_LDC_UDC_JAA_SAA_HI_KRUTI',
    'AIIMS_CRE_LDC_UDC_JAA_SAA_HI_MANGAL'
  ]);
  assert.equal(getAiimsCreProfile('AIIMS_CRE_LDC_UDC_JAA_SAA_EN').minimumNetWpm,35);
  assert.equal(getAiimsCreProfile('AIIMS_CRE_LDC_UDC_JAA_SAA_HI_MANGAL').minimumNetWpm,30);
  assert.equal(getAiimsCreProfile('AIIMS_CRE_DEO_GRADE_A_EN').minimumNetKeystrokesPerHour,8000);
});

test('AIIMS CRE profiles are approved by the standard exam API, not an AR source-profile route', async () => {
  const api=await readFile(new URL('../src/index.js',import.meta.url),'utf8');
  assert.match(api,/getAiimsCreProfile\(normalized\)/);
  assert.match(api,/aiims_cre_config/);
  assert.doesNotMatch(api,/registerArExamProfileRoutes|\/api\/admin\/ar-exam-profiles/);
});

test('AIIMS CRE codes are reactivated by the document-scope migration', async () => {
  const migration=await readFile(new URL('../migrations/0026_document_scoped_exam_profiles.sql',import.meta.url),'utf8');
  for(const code of Object.keys(AIIMS_CRE_PROFILES)) assert.ok(migration.includes(code),code);
  assert.match(migration,/WHERE code NOT IN/);
  assert.doesNotMatch(migration,/\b(DROP|TRUNCATE|DELETE FROM)\b/i);
});
