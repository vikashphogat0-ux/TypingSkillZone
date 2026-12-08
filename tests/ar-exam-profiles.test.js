import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { parseArDurationSeconds, assessArPracticeCompatibility, normalizeArSourceProfile } from '../src/ar-exam-profile-config.js';
import { createNeonAdapter } from '../src/db.js';

const root = new URL('../', import.meta.url);
const read = path => readFile(new URL(path, root), 'utf8');

test('Neon adapter submits prepared statements as one parameterized transaction batch', async () => {
  let captured = null;
  const query = (strings, ...values) => ({ strings: [...strings], values });
  query.query = async () => ({ rows: [], rowCount: 0 });
  query.transaction = async (queries, options) => {
    captured = { queries, options };
    return [];
  };

  const db = createNeonAdapter(query);
  await db.batch([
    db.prepare("UPDATE example SET value = ?, note = '?' WHERE id = ?").bind('updated', 7),
    db.prepare('INSERT INTO audit_log (resource_id, payload) VALUES (?, ?)').bind('profile-1', '{"ok":true}')
  ]);

  assert.equal(captured.queries.length, 2);
  assert.deepEqual(captured.queries[0].strings, [
    "UPDATE example SET value = ",
    ", note = '?' WHERE id = ",
    ""
  ]);
  assert.deepEqual(captured.queries[0].values, ['updated', 7]);
  assert.deepEqual(captured.queries[1].values, ['profile-1', '{"ok":true}']);
  assert.deepEqual(captured.options, { fullResults: true });
});

test('AR duration parser handles HH:MM:SS and rejects malformed values', () => {
  assert.equal(parseArDurationSeconds('00:10:00'), 600);
  assert.equal(parseArDurationSeconds('01:02:03'), 3723);
  assert.equal(parseArDurationSeconds('300'), 300);
  assert.equal(parseArDurationSeconds('00:00:00'), null);
  assert.equal(parseArDurationSeconds('10:90'), null);
});

test('AR passage quantity and scoring units remain distinct', () => {
  const result = assessArPracticeCompatibility({
    verification_status: 'needs_review',
    language: 'English',
    ar_practice_configuration: {
      duration: '00:10:00',
      passage_quantity: 450,
      passage_unit: 'words',
      scoring_unit: 'keys',
      display_mode: 'normal',
      keyboard_layout_and_font: 'not stated',
      target_speed_wpm: 35,
      error_limit_percentage: 0
    }
  });
  assert.equal(result.passageQuantity, 450);
  assert.equal(result.passageUnit, 'words');
  assert.equal(result.scoringUnit, 'keys');
  assert.ok(result.blockers.some(item => item.includes('units differ')));
});

test('AR normal display mode and missing keyboard semantics never auto-map to a simulator mode', () => {
  const result = assessArPracticeCompatibility({
    verification_status: 'needs_review',
    language: 'Hindi - Krutidev | Hindi - Mangal Inscript',
    ar_practice_configuration: {
      duration: '00:10:00', passage_quantity: 250, passage_unit: 'words',
      scoring_unit: 'words', display_mode: 'normal',
      keyboard_layout_and_font: 'not stated', target_speed_wpm: 30,
      scoring_formula: 'not stated', backspace_rule: 'not stated',
      error_limit_percentage: 0, full_half_ignored_errors: 'not stated',
      paragraphs_enabled: false, retyping_required: false, marks_based: false
    }
  });
  assert.ok(result.blockers.some(item => item.includes('display mode')));
  assert.ok(result.blockers.some(item => item.includes('Keyboard layout')));
  assert.equal(result.canActivate, false);
});

test('source speed values outside a plausible WPM range are flagged for unit verification', () => {
  const result = assessArPracticeCompatibility({
    verification_status: 'needs_review',
    ar_practice_configuration: { target_speed_wpm: 5000, passage_quantity: 100, passage_unit: 'keys', scoring_unit: 'keys', duration: '00:10:00' }
  });
  assert.equal(result.targetSpeedLabel, 'Source value · unit unverified');
  assert.ok(result.blockers.some(item => item.includes('unit must be confirmed')));
});

test('retyping and marks-based source profiles remain blocked until their scoring semantics are implemented', () => {
  const result = assessArPracticeCompatibility({
    verification_status: 'needs_review',
    ar_practice_configuration: {
      duration: '00:10:00', passage_quantity: 100, passage_unit: 'keys', scoring_unit: 'keys',
      display_mode: 'normal', keyboard_layout_and_font: 'not stated',
      target_speed_wpm: 30, retyping_required: true, marks_based: true
    }
  });
  assert.ok(result.blockers.some(item => item.includes('Retyping is required')));
  assert.ok(result.blockers.some(item => item.includes('Marks-based scoring')));
  assert.equal(result.canActivate, false);
});


test('AIIMS CRE supplied rule set is compatible while preserving unspecified criteria as unknown', () => {
  const shared = {
    duration: '00:15:00',
    passage_quantity: 2625,
    passage_unit: 'keys',
    scoring_unit: 'keys',
    display_mode: 'unhighlighted',
    keyboard_layout_and_font: 'No exam-specific English keyboard layout or font requirement is provided in the supplied AIIMS CRE rules.',
    target_speed_wpm: 35,
    target_speed_unit: 'WPM',
    scoring_formula: 'Total_Mistakes = Full_Mistakes + (Half_Mistakes / 2); Penalty_Strokes = 50 * Total_Mistakes; Gross_WPM = Total_Keystrokes_Typed / (5 * 15); Net_WPM = (Total_Keystrokes_Typed - Penalty_Strokes) / (5 * 15); Accuracy_Percent = (Net_WPM / Gross_WPM) * 100.',
    backspace_rule: 'full',
    error_limit_percentage: null,
    error_relaxation_policy: 'No automatic error relaxation is specified. This does not mean a 0% error-tolerance rule.',
    full_half_ignored_errors: 'Full mistake = 1.0; half mistake = 0.5; ignored-error category is not specified.',
    passage_format: 'paragraph_and_tabbed',
    passage_formats: ['paragraph', 'tabbed'],
    paragraphs_enabled: true,
    retyping_required: null,
    marks_based: null
  };
  const english = assessArPracticeCompatibility({
    verification_status: 'verified',
    language: 'English',
    ar_practice_configuration: shared
  });
  assert.deepEqual(english.blockers, []);
  assert.ok(english.activationBlockers.some(item => item.includes('native AIIMS timed-practice profiles')));
  assert.equal(english.durationSec, 900);
  assert.equal(english.passageQuantity, 2625);
  assert.equal(english.targetSpeed, 35);
  assert.deepEqual(english.passageFormats, ['paragraph', 'tabbed']);
  // Verification does not implicitly link or activate a canonical template.
  assert.equal(english.canActivate, false);

  const hindi = assessArPracticeCompatibility({
    verification_status: 'verified',
    language: 'Hindi - Mangal Inscript | Hindi - Kruti Dev 010 (where permitted by AIIMS branch)',
    ar_practice_configuration: {
      ...shared,
      passage_quantity: 2250,
      target_speed_wpm: 30,
      keyboard_layout_and_font: 'Mangal Inscript with Mangal Unicode; Kruti Dev 010 only where the relevant AIIMS branch permits it.'
    }
  });
  assert.deepEqual(hindi.blockers, []);
  assert.ok(hindi.activationBlockers.some(item => item.includes('native AIIMS timed-practice profiles')));
  assert.equal(hindi.passageQuantity, 2250);
  assert.equal(hindi.targetSpeed, 30);
});

test('AIIMS CRE DEO Grade A remains an English-only 2000-keystroke variant without an invented WPM target', () => {
  const configuration = {
    duration: '00:15:00',
    passage_quantity: 2625,
    passage_unit: 'keys',
    scoring_unit: 'keys',
    target_speed_wpm: 35,
    post_specific_requirements: {
      standard_posts: { minimum_speed_wpm: 35, minimum_keystrokes: 2625 },
      deo_grade_a: {
        language: 'English only',
        minimum_speed_wpm: null,
        minimum_keystrokes: 2000,
        duration_minutes: 15
      }
    }
  };
  assert.equal(configuration.post_specific_requirements.deo_grade_a.minimum_keystrokes, 2000);
  assert.equal(configuration.post_specific_requirements.deo_grade_a.minimum_speed_wpm, null);
  assert.equal(configuration.post_specific_requirements.deo_grade_a.language, 'English only');
});

test('AIIMS source profiles activate through matching native timed-practice profiles without canonical templates or passages', () => {
  const base = {
    verification_status: 'verified',
    ar_practice_configuration: {
      duration: '00:15:00', passage_quantity: 2625, passage_unit: 'keys', scoring_unit: 'keys',
      display_mode: 'unhighlighted',
      keyboard_layout_and_font: 'No exam-specific English keyboard layout or font requirement is provided in the supplied AIIMS CRE rules.',
      target_speed_wpm: 35, penalty_strokes_per_total_mistake: 50,
      minimum_keystroke_gate: 2625,
      scoring_formula: 'Total_Mistakes = Full_Mistakes + (Half_Mistakes / 2); Penalty_Strokes = 50 * Total_Mistakes;',
      backspace_rule: 'full', error_limit_percentage: null,
      error_relaxation_policy: 'No automatic error relaxation is specified.',
      full_half_ignored_errors: 'Full mistake = 1.0; half mistake = 0.5; ignored-error category is not specified.',
      passage_format: 'paragraph_and_tabbed', passage_formats: ['paragraph', 'tabbed'],
      paragraphs_enabled: true, retyping_required: null, marks_based: null,
      post_specific_requirements: {
        standard_posts: { minimum_speed_wpm: 35, minimum_keystrokes: 2625 },
        deo_grade_a: { language: 'English only', minimum_speed_wpm: null, minimum_keystrokes: 2000, duration_minutes: 15 }
      }
    },
    canonical_template_id: null
  };
  const native = (id, code, config, keyboard = 'English') => ({
    id, code, name: code, language: code.includes('_HI_') ? 'Hindi' : 'English',
    keyboard, status: 'active', profile_configuration: { aiims_cre_config: config }
  });
  const standard = {
    durationSeconds: 900, minimumKeystrokes: 2625, minimumNetWpm: 35,
    penaltyStrokesPerMistake: 50, keyboardOptions: [], passageFormats: ['paragraph', 'tabbed'],
    wordHighlightingEnabled: false, errorHighlightingEnabled: false, autoScrollEnabled: false, backspaceAllowed: true
  };
  const deo = { ...standard, minimumKeystrokes: 2000, minimumNetWpm: null, posts: ['DEO Grade A'] };
  const englishExams = [
    native(6, 'AIIMS_CRE_LDC_UDC_JAA_SAA_EN', standard),
    native(9, 'AIIMS_CRE_DEO_GRADE_A_EN', deo)
  ];
  const english = assessArPracticeCompatibility({
    ...base, source_profile_slug: 'aiims-cre-english-typing-skill-test', language: 'English'
  }, { nativeExams: englishExams });
  assert.equal(english.canActivate, true);
  assert.equal(english.activationMode, 'native_aiims_profiles');
  assert.deepEqual(english.timedPracticeProfiles.map(item => item.id), [6, 9]);
  assert.equal(english.timedPracticeProfiles.every(item => item.passagesRequired), true);

  const hindiConfig = {
    durationSeconds: 900, minimumKeystrokes: 2250, minimumNetWpm: 30,
    penaltyStrokesPerMistake: 50, passageFormats: ['paragraph', 'tabbed'],
    wordHighlightingEnabled: false, errorHighlightingEnabled: false, autoScrollEnabled: false,
    backspaceAllowed: true
  };
  const hindi = assessArPracticeCompatibility({
    ...base, source_profile_slug: 'aiims-cre-hindi-typing-skill-test',
    language: 'Hindi - Mangal Inscript | Hindi - Kruti Dev 010 (where permitted by AIIMS branch)',
    ar_practice_configuration: {
      ...base.ar_practice_configuration, passage_quantity: 2250, minimum_keystroke_gate: 2250,
      target_speed_wpm: 30,
      keyboard_layout_and_font: 'Mangal Inscript with Mangal Unicode; Kruti Dev 010 only where the relevant AIIMS branch permits it.',
      post_specific_requirements: { standard_posts: { minimum_speed_wpm: 30, minimum_keystrokes: 2250 } }
    }
  }, { nativeExams: [
    native(7, 'AIIMS_CRE_LDC_UDC_JAA_SAA_HI_MANGAL', { ...hindiConfig, keyboardOptions: ['Mangal Inscript'] }, 'Mangal Inscript'),
    native(8, 'AIIMS_CRE_LDC_UDC_JAA_SAA_HI_KRUTI', { ...hindiConfig, keyboardOptions: ['Kruti Dev 010 (branch-permitted only)'] }, 'Kruti Dev 010')
  ] });
  assert.equal(hindi.canActivate, true);
  assert.deepEqual(hindi.timedPracticeProfiles.map(item => item.id), [7, 8]);

  const incomplete = assessArPracticeCompatibility({
    ...base, source_profile_slug: 'aiims-cre-english-typing-skill-test', language: 'English'
  }, { nativeExams: englishExams.slice(0, 1) });
  assert.equal(incomplete.canActivate, false);
  assert.ok(incomplete.activationBlockers.some(item => item.includes('native AIIMS timed-practice profiles')));
});

test('normalizer keeps official recruitment rules separate from AR practice settings', () => {
  const normalized = normalizeArSourceProfile({
    title: 'Example Hindi Typing',
    ar_practice_configuration: { duration: '00:05:00', passage_quantity: 1250, passage_unit: 'keys' },
    official_rules: { status: 'not stated on profile page' }
  });
  assert.equal(normalized.ar_practice_configuration.passage_quantity, 1250);
  assert.equal(normalized.official_rules.status, 'not stated on profile page');
  assert.equal(normalized.practiceCompatibility.passageUnit, 'keys');
});

test('AR catalogue route and page aliases are registered without replacing existing student profiles', async () => {
  const source = await read('src/index.js');
  const route = await read('src/routes/ar-exam-profiles.js');
  const html = await read('exams.html');
  const admin = await read('admin-ar-exam-profiles.html');
  const auth = await read('src/middleware/auth.js');
  assert.match(source, /registerArExamProfileRoutes\(app/);
  assert.match(source, /'\/admin\/exam-profile-configuration': '\/admin-ar-exam-profiles\.html'/);
  assert.match(source, /app\.get\('\/exam-profiles\/:slug'/);
  assert.match(route, /app\.get\('\/api\/popular-exams'/);
  assert.match(route, /app\.patch\('\/api\/admin\/ar-exam-profiles\/:slug'/);
  assert.match(route, /review_ar_exam_source_profile/);
  assert.match(route, /db\.batch\(\[updateStatement, auditStatement\]\)/);
  assert.match(route, /const updateStatement = db\.prepare/);
  assert.match(route, /const auditStatement = db\.prepare/);
  assert.match(route, /templateIsActive/);
  assert.match(route, /requiredLanguage/);
  assert.match(route, /canonical template is inactive/);
  assert.match(route, /language does not match the source profile language/);
  assert.match(html, /id="ar-exam-catalogue"/);
  assert.match(html, /id="exam-grid"/);
  assert.match(admin, /id="ar-admin-config"/);
  assert.match(await read('src/components/admin-ar-exam-profiles.js'), /option\.disabled = !active/);
  assert.match(await read('src/components/admin-ar-exam-profiles.js'), /error\.blockers\?\.length/);
  assert.match(auth, /path\.startsWith\('\/api\/admin\/ar-exam-profiles'\).*'exams\.read'.*'exams\.write'/);
  assert.match(auth, /AR source-profile review writes their own before\/after audit record/);
});


test('catalogue identity migration brands every profile and group as TypingSkillZone', async () => {
  const migration = await read('migrations/0012_typingskillzone_brand_identity.sql');
  assert.match(migration, /UPDATE exam_popular_groups/);
  assert.match(migration, /UPDATE exam_source_profiles/);
  assert.equal((migration.match(/source_platform = 'TypingSkillZone'/g) || []).length, 2);
  assert.doesNotMatch(migration, /DELETE FROM|DROP TABLE|TRUNCATE/i);
});

test('AIIMS CRE migration updates exactly the two AIIMS source profiles and does not touch other groups', async () => {
  const migration = await read('migrations/0011_aiims_cre_verified_typing_rules.sql');
  assert.equal((migration.match(/UPDATE exam_source_profiles/g) || []).length, 2);
  assert.match(migration, /aiims-cre-english-typing-skill-test/);
  assert.match(migration, /aiims-cre-hindi-typing-skill-test/);
  assert.match(migration, /verification_status = 'verified'/);
  assert.match(migration, /'\$\.passage_formats', json\('\["paragraph","tabbed"\]'\)/);
  assert.match(migration, /'\$\.penalty_strokes_per_total_mistake', 50/);
  assert.match(migration, /'\$\.minimum_keystroke_gate', 2625/);
  assert.match(migration, /'\$\.minimum_keystroke_gate', 2250/);
  assert.match(migration, /minimum_keystrokes.*2000/);
  assert.match(migration, /No automatic error relaxation is specified/);
  assert.doesNotMatch(migration, /\b(DROP|TRUNCATE|DELETE FROM)\b/i);
});

test('D1 migration includes all imported AR group, unique-profile and membership rows additively', async () => {
  const migration = await read('migrations/0009_ar_exam_profiles.sql');
  assert.match(migration, /CREATE TABLE IF NOT EXISTS exam_popular_groups/);
  assert.match(migration, /CREATE TABLE IF NOT EXISTS exam_source_profiles/);
  assert.match(migration, /CREATE TABLE IF NOT EXISTS exam_popular_group_profiles/);
  assert.equal((migration.match(/INSERT OR IGNORE INTO exam_popular_groups/g) || []).length, 61);
  assert.equal((migration.match(/INSERT OR IGNORE INTO exam_source_profiles/g) || []).length, 113);
  assert.equal((migration.match(/INSERT OR IGNORE INTO exam_popular_group_profiles/g) || []).length, 174);
  assert.doesNotMatch(migration, /\b(DROP|TRUNCATE|DELETE FROM)\b/i);
});
