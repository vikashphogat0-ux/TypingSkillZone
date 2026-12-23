import test from 'node:test';
import assert from 'node:assert/strict';
import { getAiimsCreProfile } from '../src/aiims-cre-config.js';
import { getNativeAiimsPracticeRuntime } from '../src/routes/ar-exam-profiles.js';

const hindiCodes = [
  'AIIMS_CRE_LDC_UDC_JAA_SAA_HI_MANGAL',
  'AIIMS_CRE_LDC_UDC_JAA_SAA_HI_KRUTI',
  'AIIMS_CRE_LDC_UDC_JAA_SAA_HI'
];

const sourceProfile = {
  source_profile_slug: 'aiims-cre-hindi-typing-skill-test',
  language: 'Hindi',
  ar_practice_configuration: {
    duration: '00:15:00',
    passage_unit: 'keys',
    scoring_unit: 'keys',
    display_mode: 'unhighlighted',
    backspace_rule: 'full',
    passage_formats: ['paragraph', 'tabbed'],
    penalty_strokes_per_total_mistake: 50,
    keyboard_layout_and_font: 'Mangal Inscript with Mangal Unicode; Kruti Dev 010 only where the relevant AIIMS branch permits it.',
    post_specific_requirements: {
      standard_posts: {
        minimum_keystrokes: 2250,
        minimum_speed_wpm: 30
      }
    }
  }
};

function mockDb() {
  const results = hindiCodes.map((code, index) => ({
    id: index + 1,
    code,
    name: code,
    language: 'Hindi',
    status: 'active',
    profile_configuration: JSON.stringify({ aiims_cre_config: getAiimsCreProfile(code) })
  }));
  return {
    prepare() {
      return {
        all: async () => ({ results })
      };
    }
  };
}

test('AIIMS CRE Hindi native activation recognizes all three existing keyboard profiles', async () => {
  const runtime = await getNativeAiimsPracticeRuntime(mockDb(), sourceProfile);
  assert.equal(runtime.nativePracticeEngine, true);
  assert.deepEqual(runtime.nativePracticeProfiles.map(profile => profile.code), hindiCodes);
});

test('AIIMS CRE combined Hindi profile preserves both keyboard choices and qualification gates', () => {
  const profile = getAiimsCreProfile('AIIMS_CRE_LDC_UDC_JAA_SAA_HI');
  assert.equal(profile.durationSeconds, 900);
  assert.equal(profile.minimumKeystrokes, 2250);
  assert.equal(profile.minimumNetWpm, 30);
  assert.deepEqual(profile.keyboardOptions, [
    'Mangal Inscript',
    'Kruti Dev 010 (branch-permitted only)'
  ]);
});

test('AIIMS CRE combined Hindi migration is additive and stores the native profile configuration', async () => {
  const { readFile } = await import('node:fs/promises');
  const migration = await readFile(new URL('../migrations/0022_aiims_cre_hindi_combined_profile.sql', import.meta.url), 'utf8');
  assert.match(migration, /INSERT OR IGNORE INTO examinations/i);
  assert.match(migration, /AIIMS_CRE_LDC_UDC_JAA_SAA_HI/);
  assert.match(migration, /"minimumKeystrokes":2250/);
  assert.match(migration, /"minimumNetWpm":30/);
  assert.match(migration, /"keyboardOptions":\["Mangal Inscript","Kruti Dev 010 \(branch-permitted only\)"\]/);
  assert.doesNotMatch(migration, /\b(DROP|TRUNCATE|DELETE FROM)\b/i);
});

test('student profile UI exposes the AIIMS keyboard choices and requires Kruti branch confirmation', async () => {
  const { readFile } = await import('node:fs/promises');
  const practice = await readFile(new URL('../src/components/practice.js', import.meta.url), 'utf8');
  const markup = await readFile(new URL('../practice.html', import.meta.url), 'utf8');
  const api = await readFile(new URL('../src/index.js', import.meta.url), 'utf8');
  assert.match(markup, /<select id="profile-keyboard"/);
  assert.match(practice, /keyboard_options/);
  assert.match(markup, /My AIIMS branch permits Kruti Dev 010/);
  assert.match(api, /data\.krutiDevBranchPermitted !== true/);
  assert.match(api, /Kruti Dev 010 requires explicit branch-permission confirmation/);
});


test('AIIMS Hindi selected keyboard is displayed from the saved student profile through passage and test screens', async () => {
  const { readFile } = await import('node:fs/promises');
  const passages = await readFile(new URL('../src/components/passages.js', import.meta.url), 'utf8');
  const engine = await readFile(new URL('../src/components/typing-test-engine.js', import.meta.url), 'utf8');
  const markup = await readFile(new URL('../test.html', import.meta.url), 'utf8');
  const api = await readFile(new URL('../src/index.js', import.meta.url), 'utf8');
  assert.match(api, /sp\.keyboard AS profile_keyboard/);
  assert.match(passages, /profile\.keyboard\|\|exam\.keyboard/);
  assert.match(engine, /keyboardLayout:delhiPoliceAwotpoProfile\?/);
  assert.match(engine, /passage\.profile_keyboard\|\|passage\.exam_keyboard/);
  assert.match(engine, /testConfig\.keyboardLayout/);
  assert.match(markup, /id="test-keyboard-layout"/);
});


test('Passage Studio hides and disables layouts unsupported by the selected timed profile', async () => {
  const { readFile } = await import('node:fs/promises');
  const adminPassages = await readFile(new URL('../src/components/admin-passages.js', import.meta.url), 'utf8');
  assert.match(adminPassages, /function applyExamFormatRules\(\)/);
  assert.match(adminPassages, /const allowed=aiims\?\.passageFormats\|\|ahc\?\.passageFormats\|\|null/);
  assert.match(adminPassages, /input\.disabled=!isAllowed/);
  assert.match(adminPassages, /choice\.hidden=!isAllowed/);
  assert.match(adminPassages, /applyExamFormatRules\(\);/);
});
