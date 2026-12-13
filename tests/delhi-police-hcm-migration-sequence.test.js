import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';

const migrationDir = new URL('../migrations/', import.meta.url);
const names = readdirSync(migrationDir);
const hcmEnglish = '0019_delhi_police_hcm_typing_profiles.sql';
const hcmActivation = '0020_delhi_police_hcm_source_profile_activation.sql';

test('Delhi Police HCM migrations use unused sequence numbers after the current 0018 baseline', () => {
  assert.ok(names.includes(hcmEnglish), 'missing native HCM examination migration');
  assert.ok(names.includes(hcmActivation), 'missing HCM source-profile activation migration');
  assert.ok(!names.includes('0016_delhi_police_hcm_typing_profiles.sql'));
  assert.ok(!names.includes('0017_delhi_police_hcm_source_profile_activation.sql'));
  assert.equal(Number(hcmEnglish.slice(0, 4)), 19);
  assert.equal(Number(hcmActivation.slice(0, 4)), 20);
});

test('HCM migration sequence preserves additive catalogue creation and source-profile archival', () => {
  const catalogue = readFileSync(new URL('../migrations/' + hcmEnglish, import.meta.url), 'utf8');
  const activation = readFileSync(new URL('../migrations/' + hcmActivation, import.meta.url), 'utf8');

  assert.match(catalogue, /INSERT OR IGNORE INTO examinations/i);
  assert.match(activation, /UPDATE exam_source_profiles/i);
  assert.match(activation, /source_platform_ar_practice_configuration_before_native_hcm/);
  assert.match(activation, /verification_status = 'provisional'/);
});
