import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  DELHI_POLICE_HCM_PROFILES,
  getDelhiPoliceHcmProfile
} from '../src/delhi-police-hcm-config.js';
import { getNativeDelhiPoliceHcmPracticeRuntime } from '../src/routes/ar-exam-profiles.js';
import { assessArPracticeCompatibility } from '../src/ar-exam-profile-config.js';

const read = path => readFile(new URL('../' + path, import.meta.url), 'utf8');

function sourceConfig(language) {
  const hindi = language === 'Hindi';
  return {
    duration: '00:10:00',
    passage_quantity: hindi ? 350 : 400,
    target_words: hindi ? 350 : 400,
    passage_unit: 'words',
    scoring_unit: 'words',
    display_mode: 'unhighlighted',
    keyboard_layout_and_font: hindi
      ? 'Mangal Inscript, Remington GAIL and Kruti Dev 010 (user-supplied simulator options).'
      : 'English keyboard layout is not specifically prescribed in the supplied practice configuration.',
    backspace_rule: 'full',
    scoring_formula: '(total keystrokes / 5) / 10 minutes; net WPM = gross WPM - affected whole-word error count; one affected word deducts one WPM.',
    marks_based: true,
    maximum_marks: 25,
    minimum_marks: 10,
    target_speed_wpm: hindi ? 25 : 30,
    minimum_net_wpm: hindi ? 25 : 30,
    minimum_keystrokes: hindi ? 1750 : 2000,
    gross_wpm_formula: '(total keystrokes / 5) / 10',
    net_wpm_formula: 'gross WPM - whole-word error count',
    error_counting_unit: 'affected whole word',
    error_display_during_test: 'hidden',
    retyping_allowed: true,
    error_categories: ['omissions','substitutions','extra words','punctuation','capitalization','spacing and gaps','paragraph errors'],
    marks_slabs: (hindi ? [[0,25,0],[25,26,10],[26,31,12],[31,36,15],[36,41,18],[41,46,21],[46,null,25]] : [[0,30,0],[30,31,10],[31,36,12],[36,41,15],[41,46,18],[46,51,21],[51,null,25]]).map(([min,maxExclusive,marks]) => ({min,maxExclusive,marks})),
    input_mode: 'paper-to-screen',
    error_limit_percentage: null,
    error_relaxation_policy: 'No automatic error relaxation is specified. Each detected whole-word error deducts one WPM.',
    full_half_ignored_errors: 'One affected whole word counts as one full error; no half-error scoring is used.',
    passage_format: 'continuous, paragraph or tabbed',
    passage_formats: ['normal', 'continuous', 'paragraph', 'tabbed'],
    paragraphs_enabled: true,
    retyping_required: false,
    error_penalty_wpm: 1,
    practice_configuration_status: 'verified'
  };
}

function createDb() {
  const rows = Object.entries(DELHI_POLICE_HCM_PROFILES).map(([code, config], index) => ({
    id: index + 1,
    code,
    name: code,
    language: config.language,
    status: 'active',
    profile_configuration: JSON.stringify({ delhi_police_hcm_config: config })
  }));
  return { prepare: () => ({ all: async () => ({ results: rows }) }) };
}

test('registers both Delhi Police HCM language variants with fixed timed-practice rules', () => {
  assert.deepEqual(Object.keys(DELHI_POLICE_HCM_PROFILES).sort(), ['DELHI_POLICE_HCM_EN', 'DELHI_POLICE_HCM_HI']);
  assert.equal(getDelhiPoliceHcmProfile('DELHI_POLICE_HCM_EN').durationSeconds, 600);
  assert.equal(getDelhiPoliceHcmProfile('DELHI_POLICE_HCM_EN').minimumWords, 400);
  assert.equal(getDelhiPoliceHcmProfile('DELHI_POLICE_HCM_HI').minimumWords, 350);
  assert.equal(getDelhiPoliceHcmProfile('DELHI_POLICE_HCM_HI').inputMode, 'paper-to-screen');
});

test('activates existing Delhi Police HCM English and Hindi source profiles through native runtime', async () => {
  const db = createDb();
  const cases = [
    ['delhi-police-hcm-english-typing-skill-test', 'English', 'DELHI_POLICE_HCM_EN'],
    ['delhi-police-hcm-hindi-typing-skill-test', 'Hindi - Mangal Inscript / Remington GAIL / Kruti Dev', 'DELHI_POLICE_HCM_HI']
  ];
  for (const [slug, language, code] of cases) {
    const runtime = await getNativeDelhiPoliceHcmPracticeRuntime(db, {
      source_profile_slug: slug,
      language,
      ar_practice_configuration: sourceConfig(code.endsWith('_HI') ? 'Hindi' : 'English')
    });
    assert.equal(runtime.nativePracticeEngine, true, slug);
    assert.deepEqual(runtime.nativePracticeProfiles.map(item => item.code), [code]);
  }
});

test('Delhi Police HCM activates user-supplied practice rules while official scoring verification remains pending', () => {
  for (const [slug, language] of [
    ['delhi-police-hcm-english-typing-skill-test', 'English'],
    ['delhi-police-hcm-hindi-typing-skill-test', 'Hindi']
  ]) {
    const config = sourceConfig(language);
    const compatibility = assessArPracticeCompatibility({
      source_profile_slug: slug,
      verification_status: 'verified',
      source_notes: { practice_configuration_status: 'verified' },
      nativePracticeEngine: true,
      nativePracticeProfiles: [{ code: language === 'Hindi' ? 'DELHI_POLICE_HCM_HI' : 'DELHI_POLICE_HCM_EN' }],
      ar_practice_configuration: config,
      official_rules: { status: 'official_2025_notice_scoring_verified_simulator_controls_provisional', verification_scope: 'typing_duration_speed_passage_marks_and_mistake_formula' }
    });
    assert.equal(compatibility.canActivate, true, slug);
    assert.equal(compatibility.activationMode, 'native_delhi_police_hcm');
    assert.equal(compatibility.verificationStatus, 'verified');
    assert.deepEqual(compatibility.blockers, []);
  }
});

test('HCM source profiles remain blocked if their native examination profile is unavailable', () => {
  const compatibility = assessArPracticeCompatibility({
    source_profile_slug: 'delhi-police-hcm-english-typing-skill-test',
    verification_status: 'provisional',
    source_notes: { practice_configuration_status: 'verified' },
    nativePracticeEngine: false,
    ar_practice_configuration: sourceConfig('English')
  });
  assert.equal(compatibility.canActivate, false);
  assert.ok(compatibility.blockers.some(item => item.includes('native Delhi Police HCM')));
});


test('HCM finalization migration marks only the user-supplied practice specification as verified', async () => {
  const migration = await read('migrations/0021_delhi_police_hcm_user_spec_verified.sql');
  assert.match(migration, /verification_status = 'verified'/);
  assert.match(migration, /practice_configuration_status/);
  assert.match(migration, /user_supplied_practice_specification/);
  assert.match(migration, /not_required_for_user_supplied_practice/);
  assert.doesNotMatch(migration, /the user's supplied/);
  assert.match(migration, /gross_wpm_formula/);
  assert.match(migration, /minimum_keystrokes/);
  assert.match(migration, /Kruti Dev 010/);
  assert.doesNotMatch(migration, /DROP TABLE|TRUNCATE|DELETE FROM/i);
});

test('Admin profile screen exposes native HCM configuration and save workflow', async () => {
  const html = await read('admin-ar-exam-profiles.html');
  const controller = await read('src/components/admin-ar-exam-profiles.js');
  const api = await read('src/index.js');
  assert.match(html, /Delhi Police HCM · Native examination profiles/);
  assert.match(html, /hcm-native-form/);
  assert.match(controller, /hcmProfiles = examinations\.filter/);
  assert.match(controller, /validateHcmConfig/);
  assert.match(controller, /delhi_police_hcm_config:config/);
  assert.match(api, /Delhi Police HCM configuration is invalid/);
});

test('Delhi Police HCM notice-reference migration preserves existing source data', async () => {
  const migration = await read('migrations/0025_delhi_police_hcm_notice_reference_provenance.sql');
  assert.match(migration, /official_2025_notice_scoring_verified_simulator_controls_provisional/);
  assert.match(migration, /official_notice_url/);
  assert.match(migration, /typing_duration_speed_passage_marks_and_mistake_formula/);
  assert.match(migration, /official_2025_scoring_verified_simulator_controls_provisional/);
  assert.match(migration, /keyboard_layout_status/);
  assert.match(migration, /inputRestrictionsStatus/);
  assert.match(migration, /DELHI_POLICE_HCM_TYPING_OFFICIAL_2025_POLICY_V1/);
  assert.doesNotMatch(migration, /\b(DROP|TRUNCATE|DELETE FROM)\b/i);
});

test('HCM source-profile migration preserves source records and original archival provenance', async () => {
  const migration = await read('migrations/0020_delhi_police_hcm_source_profile_activation.sql');
  assert.match(migration, /75b54f21-7780-4788-8457-c2615e9e7a0c/);
  assert.match(migration, /a6a13260-4175-4122-b252-a84431433239/);
  assert.match(migration, /practice_configuration_status/);
  assert.match(migration, /pending_official_notice/);
  assert.match(migration, /verification_status = 'provisional'/);
  assert.match(migration, /source_platform_ar_practice_configuration_before_native_hcm/);
  assert.match(migration, /source_platform_official_rules_before_native_hcm/);
  assert.match(migration, /official_rules = json_patch\(COALESCE\(official_rules/);
  assert.match(migration, /json_type\(COALESCE\(source_notes/);
  assert.doesNotMatch(migration, /\b(DROP|TRUNCATE|DELETE FROM)\b/i);
});
