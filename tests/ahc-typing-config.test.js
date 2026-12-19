import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { analyzeTyping } from '../src/typing-evaluator.js';
import {
  AHC_TYPING_PROFILES,
  countPassageWords,
  evaluateAhcTyping,
  getAhcTypingProfile,
  validateAhcTypingPassage
} from '../src/ahc-typing-config.js';
import { assessArPracticeCompatibility } from '../src/ar-exam-profile-config.js';
import { getNativeAhcPracticeRuntime } from '../src/routes/ar-exam-profiles.js';

const sourceWords = count => Array.from({ length: count }, (_, index) => 'word' + index);
const ahcSourceConfig = (overrides = {}) => ({
  duration: '00:10:00',
  passage_quantity: 300,
  passage_unit: 'words',
  scoring_unit: 'words',
  display_mode: 'unhighlighted',
  keyboard_layout_and_font: 'English keyboard layout not specifically prescribed in this TypingSkillZone practice configuration.',
  backspace_rule: 'full',
  scoring_formula: 'Marks = maximum marks - ((wrong words + omitted words) * maximum marks / target words).',
  marks_based: true,
  maximum_marks: 25,
  minimum_marks: 10,
  target_words: 300,
  target_speed_wpm: 30,
  minimum_net_wpm: 30,
  input_mode: 'screen-to-screen',
  error_limit_percentage: null,
  error_relaxation_policy: 'No automatic error relaxation is specified.',
  full_half_ignored_errors: 'Not used; one word-level deduction per wrong or omitted word.',
  passage_format: 'continuous, paragraph or tabbed',
  passage_formats: ['continuous', 'paragraph', 'tabbed'],
  paragraphs_enabled: true,
  retyping_required: false,
  ...overrides
});

test('registers all five AHC TypingSkillZone native practice profiles', () => {
  assert.deepEqual(Object.keys(AHC_TYPING_PROFILES).sort(), [
    'AHC_JA_PA_EN',
    'AHC_JA_PA_HI_MANGAL',
    'AHC_RO_ARO_CA_EN',
    'AHC_STENO_EN',
    'AHC_STENO_HI_MANGAL'
  ]);
  assert.equal(getAhcTypingProfile('AHC_JA_PA_EN').durationSeconds, 600);
  assert.equal(getAhcTypingProfile('AHC_JA_PA_EN').targetWords, 300);
  assert.equal(getAhcTypingProfile('AHC_JA_PA_EN').minimumNetWpm, 30);
  assert.equal(getAhcTypingProfile('AHC_JA_PA_EN').maximumMarks, 25);
  assert.equal(getAhcTypingProfile('AHC_JA_PA_EN').minimumMarks, 10);
  assert.equal(getAhcTypingProfile('AHC_JA_PA_HI_MANGAL').targetWords, 250);
  assert.deepEqual(getAhcTypingProfile('AHC_JA_PA_HI_MANGAL').keyboardOptions, ['Mangal Inscript']);
  assert.equal(getAhcTypingProfile('AHC_RO_ARO_CA_EN').durationSeconds, 1200);
  assert.equal(getAhcTypingProfile('AHC_RO_ARO_CA_EN').maximumMarks, 50);
  assert.equal(getAhcTypingProfile('AHC_RO_ARO_CA_EN').minimumMarks, 25);
});

test('keeps the Stenographer shorthand component explicitly pending', () => {
  for (const code of ['AHC_STENO_EN', 'AHC_STENO_HI_MANGAL']) {
    const profile = getAhcTypingProfile(code);
    assert.equal(profile.durationSeconds, 600);
    assert.equal(profile.maximumMarks, 25);
    assert.deepEqual(profile.shorthandComponent, { status: 'pending', maximumMarks: 50 });
  }
});

test('applies exact word-level marks for twelve wrong words', () => {
  const profile = getAhcTypingProfile('AHC_JA_PA_EN');
  const source = sourceWords(300);
  const typed = [...source];
  for (let index = 0; index < 12; index += 1) typed[index] = 'incorrect' + index;
  const analysis = analyzeTyping(source.join(' '), typed.join(' '));
  const score = evaluateAhcTyping({ analysis, durationSeconds: 600, profile });
  assert.equal(score.errorCount, 12);
  assert.equal(score.wrongWords, 12);
  assert.equal(score.omittedWords, 0);
  assert.equal(score.marksObtained, 24);
  assert.equal(score.netWPM, 28.8);
  assert.equal(score.qualified, false);
});

test('does not deduct marks for extra words beyond the supplied passage', () => {
  const profile = getAhcTypingProfile('AHC_JA_PA_EN');
  const source = sourceWords(300);
  const typed = source.concat(['extra', 'extra2']);
  const analysis = analyzeTyping(source.join(' '), typed.join(' '));
  const score = evaluateAhcTyping({ analysis, durationSeconds: 600, profile });
  assert.equal(score.extraWords, 2);
  assert.equal(score.errorCount, 0);
  assert.equal(score.marksObtained, 25);
});

test('deducts one exact word ratio for a single substitution', () => {
  const profile = getAhcTypingProfile('AHC_JA_PA_EN');
  const source = sourceWords(300);
  const typed = [...source];
  typed[100] = 'incorrect';
  const analysis = analyzeTyping(source.join(' '), typed.join(' '));
  const score = evaluateAhcTyping({ analysis, durationSeconds: 600, profile });
  assert.equal(score.wrongWords, 1);
  assert.equal(score.omittedWords, 0);
  assert.equal(score.marksObtainedExact, 25 - (25 / 300));
  assert.equal(score.marksObtained, 24.92);
  assert.equal(score.marksGateMet, true);
});

test('counts an omitted word once and applies the same word-level deduction', () => {
  const profile = getAhcTypingProfile('AHC_JA_PA_HI_MANGAL');
  const source = sourceWords(250);
  source.splice(90, 1);
  const analysis = analyzeTyping(sourceWords(250).join(' '), source.join(' '));
  const score = evaluateAhcTyping({ analysis, durationSeconds: 600, profile });
  assert.equal(score.wrongWords, 0);
  assert.equal(score.omittedWords, 1);
  assert.equal(score.errorCount, 1);
  assert.equal(score.marksObtained, 24.9);
});

test('deducts untouched passage tail as omitted words in AHC word-level marks', () => {
  const profile = getAhcTypingProfile('AHC_JA_PA_EN');
  const source = sourceWords(300);
  const typed = source.slice(0, 150);
  const analysis = analyzeTyping(source.join(' '), typed.join(' '));
  const score = evaluateAhcTyping({ analysis, durationSeconds: 600, profile });
  assert.equal(analysis.wordStats.unattemptedWords, 150);
  assert.equal(score.omittedWords, 150);
  assert.equal(score.errorCount, 150);
  assert.equal(score.marksObtained, 12.5);
  assert.equal(score.netWPM, 15);
  assert.equal(score.qualified, false);
});

test('uses the actual given passage word count for per-word marks', () => {
  const profile = getAhcTypingProfile('AHC_JA_PA_EN');
  const source = sourceWords(320);
  const typed = [...source];
  for (let index = 0; index < 12; index += 1) typed[index] = 'incorrect' + index;
  const analysis = analyzeTyping(source.join(' '), typed.join(' '));
  const score = evaluateAhcTyping({ analysis, durationSeconds: 600, profile });
  assert.equal(score.marksPerWordDenominator, 320);
  assert.equal(score.marksObtained, 24.06);
});

test('uses the RO/ARO/CA 20-minute, 500-word, 50-mark configuration', () => {
  const profile = getAhcTypingProfile('AHC_RO_ARO_CA_EN');
  const source = sourceWords(500);
  const typed = [...source];
  for (let index = 0; index < 10; index += 1) typed[index] = 'incorrect' + index;
  const analysis = analyzeTyping(source.join(' '), typed.join(' '));
  const score = evaluateAhcTyping({ analysis, durationSeconds: 1200, profile });
  assert.equal(score.errorCount, 10);
  assert.equal(score.marksObtained, 49);
  assert.equal(score.netWPM, 24.5);
  assert.equal(score.qualified, false);
});

test('validates AHC passage minimum word count and supported layouts', () => {
  const profile = getAhcTypingProfile('AHC_JA_PA_EN');
  assert.equal(countPassageWords(sourceWords(300).join(' ')), 300);
  assert.equal(validateAhcTypingPassage('AHC_JA_PA_EN', sourceWords(299).join(' '), 'continuous') !== null, true);
  assert.equal(validateAhcTypingPassage('AHC_JA_PA_EN', sourceWords(300).join(' '), 'continuous'), null);
  assert.equal(validateAhcTypingPassage('AHC_JA_PA_EN', sourceWords(300).join(' '), 'normal'), null);
  assert.equal(validateAhcTypingPassage('AHC_JA_PA_EN', sourceWords(300).join(' '), 'unsupported') !== null, true);
});

test('requires Mangal Unicode formatter font for AHC Hindi passages', () => {
  const passage = sourceWords(250).join(' ');
  assert.match(validateAhcTypingPassage('AHC_JA_PA_HI_MANGAL', passage, 'normal', { fontFamily: 'auto' }), /Mangal Unicode/);
  assert.equal(validateAhcTypingPassage('AHC_JA_PA_HI_MANGAL', passage, 'normal', { fontFamily: 'mangal' }), null);
});

test('requires Mangal Unicode formatter font for AHC Hindi passages', () => {
  const passage = sourceWords(250).join(' ');
  assert.match(validateAhcTypingPassage('AHC_JA_PA_HI_MANGAL', passage, 'normal', { fontFamily: 'auto' }), /Mangal Unicode/);
  assert.equal(validateAhcTypingPassage('AHC_JA_PA_HI_MANGAL', passage, 'normal', { fontFamily: 'mangal' }), null);
});

test('requires Mangal Unicode formatter font for AHC Hindi passages', () => {
  const passage = sourceWords(250).join(' ');
  assert.match(validateAhcTypingPassage('AHC_JA_PA_HI_MANGAL', passage, 'normal', { fontFamily: 'auto' }), /Mangal Unicode/);
  assert.equal(validateAhcTypingPassage('AHC_JA_PA_HI_MANGAL', passage, 'normal', { fontFamily: 'mangal' }), null);
});

test('allows admin overrides while preserving the AHC profile identity', () => {
  const profile = getAhcTypingProfile({
    code: 'AHC_JA_PA_EN',
    profile_configuration: JSON.stringify({ ahc_typing_config: { minimumMarks: 12, targetWords: 300 } })
  });
  assert.equal(profile.minimumMarks, 12);
  assert.equal(profile.targetWords, 300);
});

test('activates existing AHC source profiles through the matching native variants', async () => {
  const rows = Object.entries(AHC_TYPING_PROFILES).map(([code, config], index) => ({
    id: index + 1,
    code,
    name: code,
    language: config.language,
    status: 'active',
    profile_configuration: JSON.stringify({ ahc_typing_config: config })
  }));
  const db = { prepare: () => ({ all: async () => ({ results: rows }) }) };
  const cases = [
    ['allahabad-high-court-english-typing-ahc', 'English', ahcSourceConfig(), 2],
    ['allahabad-high-court-hindi-typing-ahc', 'Hindi - Mangal Inscript', ahcSourceConfig({
      duration: '00:10:00', passage_quantity: 250, target_words: 250,
      target_speed_wpm: 25, minimum_net_wpm: 25, keyboard_layout_and_font: 'Mangal Unicode with Mangal Inscript only.'
    }), 2],
    ['allahabad-high-court-ro-aro-english-typing-ahc', 'English', ahcSourceConfig({
      duration: '00:20:00', passage_quantity: 500, target_words: 500,
      target_speed_wpm: 25, minimum_net_wpm: 25, maximum_marks: 50, minimum_marks: 25
    }), 1]
  ];
  for (const [slug, language, config, expectedCount] of cases) {
    const result = await getNativeAhcPracticeRuntime(db, {
      source_profile_slug: slug,
      language,
      ar_practice_configuration: config
    });
    assert.equal(result.nativePracticeEngine, true, slug);
    assert.equal(result.nativePracticeProfiles.length, expectedCount, slug);
  }
});

test('AHC source compatibility identifies TypingSkillZone native activation, not an official endorsement', () => {
  const compatibility = assessArPracticeCompatibility({
    source_profile_slug: 'allahabad-high-court-english-typing-ahc',
    verification_status: 'provisional',
    source_notes: { practice_configuration_status: 'verified' },
    nativePracticeEngine: true,
    nativePracticeProfiles: [{ code: 'AHC_JA_PA_EN' }, { code: 'AHC_STENO_EN' }],
    ar_practice_configuration: ahcSourceConfig()
  });
  assert.equal(compatibility.canActivate, true);
  assert.equal(compatibility.activationMode, 'native_ahc_typing');
  assert.equal(compatibility.verificationStatus, 'provisional');
  assert.equal(compatibility.practiceConfigurationVerified, true);
  assert.deepEqual(compatibility.blockers, []);
});

test('does not activate AHC source profiles if the native engine is unavailable', () => {
  const compatibility = assessArPracticeCompatibility({
    source_profile_slug: 'allahabad-high-court-english-typing-ahc',
    verification_status: 'verified',
    nativePracticeEngine: false,
    ar_practice_configuration: ahcSourceConfig()
  });
  assert.equal(compatibility.canActivate, false);
  assert.ok(compatibility.blockers.some(item => item.includes('native TypingSkillZone AHC')));
});

test('AHC migration is additive and does not seed passages', () => {
  const migration = fs.readFileSync(new URL('../migrations/0015_ahc_typing_practice_profiles.sql', import.meta.url), 'utf8');
  assert.equal((migration.match(/'AHC_[A-Z_]+',/g) || []).length >= 5, true);
  assert.match(migration, /INSERT OR IGNORE INTO examinations/);
  assert.match(migration, /UPDATE exam_source_profiles/);
  assert.doesNotMatch(migration, /INSERT INTO passages/i);
  assert.doesNotMatch(migration, /DELETE FROM|DROP TABLE|TRUNCATE/i);
});

test('AHC admin and student interfaces expose the native practice profiles', () => {
  const adminHtml = fs.readFileSync(new URL('../admin-ar-exam-profiles.html', import.meta.url), 'utf8');
  const adminJs = fs.readFileSync(new URL('../src/components/admin-ar-exam-profiles.js', import.meta.url), 'utf8');
  const practiceJs = fs.readFileSync(new URL('../src/components/practice.js', import.meta.url), 'utf8');
  const passagesJs = fs.readFileSync(new URL('../src/components/passages.js', import.meta.url), 'utf8');
  const passageStudioJs = fs.readFileSync(new URL('../src/components/admin-passages.js', import.meta.url), 'utf8');
  const engineJs = fs.readFileSync(new URL('../src/components/typing-test-engine.js', import.meta.url), 'utf8');
  const resultsJs = fs.readFileSync(new URL('../src/components/results.js', import.meta.url), 'utf8');
  const resultViewJs = fs.readFileSync(new URL('../src/components/typing-analysis-view.js', import.meta.url), 'utf8');
  const apiJs = fs.readFileSync(new URL('../src/index.js', import.meta.url), 'utf8');
  assert.match(adminHtml, /Allahabad High Court/);
  assert.match(adminJs, /renderAhcProfiles/);
  assert.match(adminJs, /AHC TypingSkillZone practice configuration saved/);
  assert.match(practiceJs, /ahc_typing_config/);
  assert.match(passagesJs, /ahc_typing_config/);
  assert.match(passagesJs, /!exam\.aiims_cre_config&&!exam\.ahc_typing_config/);
  assert.match(passageStudioJs, /TypingSkillZone AHC requires at least/);
  assert.match(passageStudioJs, /Mangal Unicode/);
  assert.match(passageStudioJs, /applyAhcFontRule/);
  assert.match(passageStudioJs, /SCREEN TO SCREEN/);
  assert.match(engineJs, /evaluateAhcTyping/);
  assert.match(engineJs, /ahcTypingConfig/);
  assert.match(apiJs, /getAhcTypingProfile\(record\)/);
  assert.match(apiJs, /evaluateAhcTyping\(/);
  assert.match(apiJs, /formatter_config/);
  assert.match(apiJs, /formatter_config/);
  assert.match(apiJs, /formatter_config/);
  assert.match(resultsJs, /maximum_marks/);
  assert.match(resultViewJs, /Marks obtained/);
  assert.match(passageStudioJs, /Allahabad High Court · TypingSkillZone practice/);
});

