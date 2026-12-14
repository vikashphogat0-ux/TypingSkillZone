import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { assessArPracticeCompatibility } from '../src/ar-exam-profile-config.js';

const read = path => readFile(new URL('../' + path, import.meta.url), 'utf8');

const aiimsEnglishProfile = {
  source_profile_slug: 'aiims-cre-english-typing-skill-test',
  verification_status: 'verified',
  canonical_template_id: null,
  nativePracticeEngine: true,
  nativePracticeProfiles: [
    { code: 'AIIMS_CRE_LDC_UDC_JAA_SAA_EN' },
    { code: 'AIIMS_CRE_DEO_GRADE_A_EN' }
  ],
  ar_practice_configuration: {
    duration: '00:15:00',
    passage_quantity: 2625,
    passage_unit: 'keys',
    scoring_unit: 'keys',
    display_mode: 'unhighlighted',
    keyboard_layout_and_font: 'No exam-specific English keyboard layout or font requirement is provided in the supplied AIIMS CRE rules.',
    scoring_formula: 'Gross and net WPM are calculated from typed keystrokes over 15 minutes.',
    backspace_rule: 'full',
    error_limit_percentage: null,
    error_relaxation_policy: 'No automatic error relaxation is specified.',
    full_half_ignored_errors: 'Full mistake = 1; half mistake = 0.5.',
    passage_format: 'paragraph_and_tabbed',
    target_speed_wpm: 35,
    retyping_required: null,
    marks_based: null
  }
};

test('verified AIIMS source profiles can activate through native practice profiles without a canonical template', () => {
  const compatibility = assessArPracticeCompatibility(aiimsEnglishProfile);
  assert.equal(compatibility.canActivate, true);
  assert.equal(compatibility.activationMode, 'native_aiims_cre');
  assert.equal(compatibility.nativePracticeEngine, true);
  assert.deepEqual(compatibility.nativePracticeProfiles.map(item => item.code), ['AIIMS_CRE_LDC_UDC_JAA_SAA_EN', 'AIIMS_CRE_DEO_GRADE_A_EN']);
  assert.deepEqual(compatibility.blockers, []);
});

test('AIIMS source profiles remain inactive when their native practice engine is unavailable', () => {
  const compatibility = assessArPracticeCompatibility({ ...aiimsEnglishProfile, nativePracticeEngine: false });
  assert.equal(compatibility.canActivate, false);
  assert.ok(compatibility.blockers.some(item => item.includes('native AIIMS CRE timed-practice profiles')));
});

test('native AIIMS activation validates both language-specific examination variants and their stored rules', async () => {
  const routes = await read('src/routes/ar-exam-profiles.js');
  assert.match(routes, /AIIMS_CRE_LDC_UDC_JAA_SAA_EN/);
  assert.match(routes, /AIIMS_CRE_DEO_GRADE_A_EN/);
  assert.match(routes, /AIIMS_CRE_LDC_UDC_JAA_SAA_HI_MANGAL/);
  assert.match(routes, /AIIMS_CRE_LDC_UDC_JAA_SAA_HI_KRUTI/);
  assert.match(routes, /AIIMS_CRE_LDC_UDC_JAA_SAA_HI(?!_)/);
  assert.match(routes, /penaltyStrokesPerMistake/);
  assert.match(routes, /nativePracticeEngine: profiles.length === expected.length/);
  assert.match(routes, /getNativeAiimsPracticeRuntime/);
});

test('AIIMS activation status explicitly keeps passage upload separate from profile activation', async () => {
  const detail = await read('src/components/ar-exam-profile.js');
  const admin = await read('src/components/admin-ar-exam-profiles.js');
  assert.match(detail, /Passage upload is managed separately in Admin/);
  assert.match(admin, /Passage upload is not required for activation/);
});
