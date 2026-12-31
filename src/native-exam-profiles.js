import { countKeystrokes } from './typing-evaluator.js';

/**
 * Native typing profiles defined in this module. Public availability is
 * controlled by the explicit allowlist below; other approved exam families
 * may be defined in dedicated modules. Each profile is cycle-scoped, and
 * simulator behaviour is labelled separately from official recruitment rules.
 */
const freezeProfile = value => Object.freeze({
  inputMode: 'screen-to-screen',
  passageFormats: Object.freeze(['paragraph', 'continuous']),
  ...value,
  keyboardOptions: Object.freeze([...(value.keyboardOptions || [])])
});

const SSC_CATEGORY_LIMITS = Object.freeze({
  UR: 7, EWS: 10, OBC: 10, SC: 10, ST: 10, ESM: 10,
  OH: 10, HH: 10, VH: 10, 'PWD-OTHERS': 10
});

const nativeProfiles = {
  SSC_CHSL_2026_LDC_JSA_EN: freezeProfile({
    code: 'SSC_CHSL_2026_LDC_JSA_EN', family: 'SSC', authority: 'Staff Selection Commission', keyboardLockedAtStart: true, languageChoiceLocked: true,
    name: 'SSC CHSL 2026 — LDC/JSA English', language: 'English', recruitmentCycle: 'CHSLE 2026',
    profileVersion: 1, durationSeconds: 600,
    minimumWpm: 35, minimumKeystrokesPerHour: 10500,
    speedBasis: 'correct_key_depressions_per_hour; 5 key depressions per word equivalent',
    keyboardOptions: ['English (US)'], defaultKeyboard: 'English (US)',
    keyboardPolicy: 'English medium selected in application; simulator English keyboard',
    inputMode: 'screen-to-screen', inputModeStatus: 'simulator_default_not_prescribed_in_ssc_notice',
    backspaceRule: 'full', deleteAllowed: false, arrowKeysAllowed: false, pasteDisabled: true,
    editingControlsStatus: 'Delete and arrow-key rules are not specified in the supplied SSC profile; disabled as simulator defaults.',
    retypeAllowed: false, errorHighlightingEnabled: false, wordHighlightingEnabled: false, autoScrollEnabled: false,
    errorClassificationStatus: 'official_ssc_revised_typing_dest_guidelines_2022',
    errorPercentageFormulaStatus: 'diagnostic_only_simulator_formula; 2026 notice does not publish a category cutoff or denominator formula',
    scoringStrategy: 'ssc_typing_error_percentage_v1', maximumErrorPercentage: 7,
    errorLimitsByCategory: SSC_CATEGORY_LIMITS,
    errorFormula: 'full_plus_half_over_two_divided_by_master_words', practiceOnly: true,
    qualificationStatus: 'practice threshold from supplied rules; verify the applicable current-cycle SSC notice before official qualification',
    sourceUrl: 'https://sscsr.gov.in/indexes/pdf_view?file=pJRuXmZKzxHjdXlU23K98A%2Fkp99uV16cUUHPnsIVQ8mX6r5kzc1pOZecSQLk0OlY5%2FJ4T9MM%2BpJ3LVQ39Nn5jPpiTInsN5Ra1nFHqGjN3LJPEJXUcub4b76%2B2Yjtxbjw0KcFUlxAsTTler0E8o%2Bkuw%3D%3D&token=0751b216aaad6eb2457b2f2525895d3c1b08a045dff15168677420b38fe7afb1',
    mistakeGuidelinesUrl: 'https://ssc.nic.in/SSCFileServer/PortalManagement/UploadedFiles/Important_Notice_latest_news_20062022.pdf',
    sourceStatus: 'official_2026_notice_and_2022_mistake_guidelines_verified'
  }),
  SSC_CHSL_2026_LDC_JSA_HI: freezeProfile({
    code: 'SSC_CHSL_2026_LDC_JSA_HI', family: 'SSC', authority: 'Staff Selection Commission',
    name: 'SSC CHSL 2026 — LDC/JSA Hindi', language: 'Hindi', recruitmentCycle: 'CHSLE 2026',
    profileVersion: 1, durationSeconds: 600,
    minimumWpm: 30, minimumKeystrokesPerHour: 9000,
    speedBasis: 'correct_key_depressions_per_hour; 5 key depressions per word equivalent',
    keyboardOptions: ['Mangal'], defaultKeyboard: 'Mangal',
    languageChoiceLocked: true, keyboardLockedAtStart: true,
    keyboardPolicy: 'Mangal font only is mandatory under the 2026 SSC notice',
    inputMode: 'screen-to-screen', inputModeStatus: 'simulator_default_not_prescribed_in_ssc_notice',
    backspaceRule: 'full', deleteAllowed: false, arrowKeysAllowed: false, pasteDisabled: true,
    editingControlsStatus: 'Delete and arrow-key rules are not specified in the supplied SSC profile; disabled as simulator defaults.',
    retypeAllowed: false, errorHighlightingEnabled: false, wordHighlightingEnabled: false, autoScrollEnabled: false,
    errorClassificationStatus: 'official_ssc_revised_typing_dest_guidelines_2022',
    errorPercentageFormulaStatus: 'diagnostic_only_simulator_formula; 2026 notice does not publish a category cutoff or denominator formula',
    scoringStrategy: 'ssc_typing_error_percentage_v1', maximumErrorPercentage: 7,
    errorLimitsByCategory: SSC_CATEGORY_LIMITS,
    errorFormula: 'full_plus_half_over_two_divided_by_master_words', practiceOnly: true,
    qualificationStatus: 'practice threshold from supplied rules; verify the applicable current-cycle SSC notice before official qualification',
    sourceUrl: 'https://sscsr.gov.in/indexes/pdf_view?file=pJRuXmZKzxHjdXlU23K98A%2Fkp99uV16cUUHPnsIVQ8mX6r5kzc1pOZecSQLk0OlY5%2FJ4T9MM%2BpJ3LVQ39Nn5jPpiTInsN5Ra1nFHqGjN3LJPEJXUcub4b76%2B2Yjtxbjw0KcFUlxAsTTler0E8o%2Bkuw%3D%3D&token=0751b216aaad6eb2457b2f2525895d3c1b08a045dff15168677420b38fe7afb1',
    mistakeGuidelinesUrl: 'https://ssc.nic.in/SSCFileServer/PortalManagement/UploadedFiles/Important_Notice_latest_news_20062022.pdf',
    sourceStatus: 'official_2026_notice_and_2022_mistake_guidelines_verified'
  }),
  SSC_CHSL_2026_DEO_EN: freezeProfile({
    code: 'SSC_CHSL_2026_DEO_EN', family: 'SSC', authority: 'Staff Selection Commission', keyboardLockedAtStart: true, languageChoiceLocked: true,
    name: 'SSC CHSL 2026 — DEO English Skill Test (8,000 KDPH)', language: 'English',
    recruitmentCycle: 'CHSLE 2026', profileVersion: 1, durationSeconds: 900,
    minimumKeystrokesPerHour: 8000, targetPassageKeystrokes: { min: 2000, max: 2200 },
    speedBasis: 'correct_key_depressions_per_hour',
    keyboardOptions: ['English (US)'], defaultKeyboard: 'English (US)',
    inputMode: 'paper-to-screen', inputModeOptions: ['paper-to-screen', 'screen-to-screen'],
    inputModeStatus: 'printed_matter_supplied; official notice also permits passage display on computer screen',
    backspaceRule: 'full', deleteAllowed: false, arrowKeysAllowed: false, pasteDisabled: true,
    editingControlsStatus: 'Delete and arrow-key rules are not specified in the supplied SSC profile; disabled as simulator defaults.',
    retypeAllowed: false, errorHighlightingEnabled: false, wordHighlightingEnabled: false, autoScrollEnabled: false,
    scoringStrategy: 'ssc_deo_keystroke_speed_v1', practiceOnly: false,
    sourceUrl: 'https://sscsr.gov.in/indexes/pdf_view?file=pJRuXmZKzxHjdXlU23K98A%2Fkp99uV16cUUHPnsIVQ8mX6r5kzc1pOZecSQLk0OlY5%2FJ4T9MM%2BpJ3LVQ39Nn5jPpiTInsN5Ra1nFHqGjN3LJPEJXUcub4b76%2B2Yjtxbjw0KcFUlxAsTTler0E8o%2Bkuw%3D%3D&token=0751b216aaad6eb2457b2f2525895d3c1b08a045dff15168677420b38fe7afb1',
    sourceStatus: 'official_2026_notice_verified'
  }),
  SSC_CHSL_2026_DEO_A_EN: freezeProfile({
    code: 'SSC_CHSL_2026_DEO_A_EN', family: 'SSC', authority: 'Staff Selection Commission', keyboardLockedAtStart: true, languageChoiceLocked: true,
    name: 'SSC CHSL 2026 — DEO Grade A English Skill Test (15,000 KDPH)', language: 'English',
    recruitmentCycle: 'CHSLE 2026', profileVersion: 1, durationSeconds: 900,
    minimumKeystrokesPerHour: 15000, targetPassageKeystrokes: { min: 3700, max: 4000 },
    speedBasis: 'correct_key_depressions_per_hour',
    keyboardOptions: ['English (US)'], defaultKeyboard: 'English (US)',
    inputMode: 'paper-to-screen', inputModeOptions: ['paper-to-screen', 'screen-to-screen'],
    inputModeStatus: 'printed_matter_supplied; official notice also permits passage display on computer screen',
    backspaceRule: 'full', deleteAllowed: false, arrowKeysAllowed: false, pasteDisabled: true,
    editingControlsStatus: 'Delete and arrow-key rules are not specified in the supplied SSC profile; disabled as simulator defaults.',
    retypeAllowed: false, errorHighlightingEnabled: false, wordHighlightingEnabled: false, autoScrollEnabled: false,
    scoringStrategy: 'ssc_deo_keystroke_speed_v1', practiceOnly: false,
    sourceUrl: 'https://sscsr.gov.in/indexes/pdf_view?file=pJRuXmZKzxHjdXlU23K98A%2Fkp99uV16cUUHPnsIVQ8mX6r5kzc1pOZecSQLk0OlY5%2FJ4T9MM%2BpJ3LVQ39Nn5jPpiTInsN5Ra1nFHqGjN3LJPEJXUcub4b76%2B2Yjtxbjw0KcFUlxAsTTler0E8o%2Bkuw%3D%3D&token=0751b216aaad6eb2457b2f2525895d3c1b08a045dff15168677420b38fe7afb1',
    sourceStatus: 'official_2026_notice_verified'
  }),

  SSC_CGL_2026_DEST_EN: freezeProfile({
    code: 'SSC_CGL_2026_DEST_EN', family: 'SSC', authority: 'Staff Selection Commission', keyboardLockedAtStart: true, languageChoiceLocked: true,
    name: 'SSC CGL 2026 — DEST English (practice profile)', language: 'English',
    recruitmentCycle: 'CGLE 2026', profileVersion: 1, durationSeconds: 900,
    targetPassageKeystrokes: { min: 2000, max: 2000 }, minimumKeystrokesPerHour: 8000,
    errorLimitsByCategory: { UR: 20 }, errorLimitStatus: 'reference_only',
    speedBasis: '15-minute DEST task; numeric qualifying speed not specified in central notice',
    keyboardOptions: ['English (US)'], defaultKeyboard: 'English (US)',
    inputMode: 'screen-to-screen', inputModeStatus: 'simulator default; central notice leaves conduct details to regional instructions',
    backspaceRule: 'full', deleteAllowed: false, arrowKeysAllowed: false, pasteDisabled: true,
    editingControlsStatus: 'Delete and arrow-key rules are not specified in the supplied SSC profile; disabled as simulator defaults.',
    retypeAllowed: false, errorHighlightingEnabled: false, wordHighlightingEnabled: false, autoScrollEnabled: false,
    scoringStrategy: 'ssc_cgl_dest_practice_only_v1', practiceOnly: true,
    qualificationStatus: 'practice_only_pending_region_specific_DEST_evaluation_instructions',
    sourceUrl: 'https://ssc.gov.in/api/attachment/uploads/masterData/NoticeBoards/Notice_of_adv_cgl_2026.pdf',
    sourceStatus: 'official_2026_notice_verified; exact evaluation and qualifying standards delegated to regional instructions'
  }),
  SSC_CGL_2026_DEST_EN_SCRIBE: freezeProfile({
    code: 'SSC_CGL_2026_DEST_EN_SCRIBE', family: 'SSC', authority: 'Staff Selection Commission',
    name: 'SSC CGL 2026 — DEST English Scribe (practice profile)', language: 'English',
    recruitmentCycle: 'CGLE 2026', profileVersion: 1, durationSeconds: 1200,
    targetPassageKeystrokes: { min: 2000, max: 2000 },
    speedBasis: '20-minute DEST session including official five-minute compensatory time',
    keyboardOptions: ['English (US)'], defaultKeyboard: 'English (US)',
    inputMode: 'screen-to-screen', inputModeStatus: 'simulator default; central notice leaves conduct details to regional instructions',
    backspaceRule: 'full', deleteAllowed: true, arrowKeysAllowed: true, pasteDisabled: true,
    retypeAllowed: false, errorHighlightingEnabled: false, wordHighlightingEnabled: false, autoScrollEnabled: false,
    scoringStrategy: 'ssc_cgl_dest_practice_only_v1', practiceOnly: true,
    eligibilityRequired: true,
    qualificationStatus: 'practice_only_pending_region_specific_DEST_evaluation_instructions',
    sourceUrl: 'https://ssc.gov.in/api/attachment/uploads/masterData/NoticeBoards/Notice_of_adv_cgl_2026.pdf',
    sourceStatus: 'official_2026_notice_verified; exact evaluation and qualifying standards delegated to regional instructions'
  }),
  RRB_NTPC_2024_CBTST_EN: freezeProfile({
    code: 'RRB_NTPC_2024_CBTST_EN', family: 'RAILWAY', authority: 'Railway Recruitment Boards',
    name: 'RRB NTPC 2024 — CBTST English', language: 'English',
    recruitmentCycle: 'CEN 05/2024 Graduate', profileVersion: 1,
    durationSeconds: 600, minimumNetWpm: 30, minimumAttemptedWords: 300,
    minimumPassageWords: 300, passageWordTarget: 300, requireFullPassageCompletion: true, errorRelaxationPercentage: 5,
    errorFormula: 'full_plus_half_over_two_less_exact_five_percent_of_typed_words',
    errorClassificationStatus: 'official_special_instructions_do_not_enumerate_full_half_error_categories; simulator_category_mapping_is_practice_only',
    keyboardOptions: ['English (US)'], defaultKeyboard: 'English (US)',
    inputMode: 'screen-to-screen', inputModeStatus: 'simulator_default_not_prescribed_in_rrb_special_instructions', inputRestrictionsStatus: 'official notice prohibits editing tools; individual key-control mapping is simulator implementation', backspaceRule: 'disabled', deleteAllowed: false,
    arrowKeysAllowed: false, pasteDisabled: true, retypeAllowed: true,
    retypePolicy: 'after completing the full passage, candidate may restart from beginning within the 10-minute test',
    errorHighlightingEnabled: false, wordHighlightingEnabled: false, autoScrollEnabled: false,
    scoringStrategy: 'rrb_ntpc_cbtst_v1', practiceOnly: false,
    warmupSeconds: 60, breakSeconds: 60,
    warmupTextStatus: 'simulator reuses the assigned passage for unscored warm-up; the official notice does not provide a separate practice passage',
    sourceUrl: 'https://www.rrbcdg.gov.in/uploads/2024/05-NTPCG/052024-CBTST_Instructions.pdf',
    corrigendumUrl: 'https://www.rrbcdg.gov.in/uploads/2024/05-NTPCG/052024NTPCG-CBTST-Corrigendum-5.pdf',
    sourceStatus: 'official_rrb_cen_05_2024_graduate_cbtst_instructions_verified'
  }),
  RRB_NTPC_2024_CBTST_HI: freezeProfile({
    code: 'RRB_NTPC_2024_CBTST_HI', family: 'RAILWAY', authority: 'Railway Recruitment Boards',
    name: 'RRB NTPC 2024 — CBTST Hindi', language: 'Hindi',
    recruitmentCycle: 'CEN 05/2024 Graduate', profileVersion: 1,
    durationSeconds: 600, minimumNetWpm: 25, minimumAttemptedWords: 250,
    minimumPassageWords: 250, passageWordTarget: 250, requireFullPassageCompletion: true, errorRelaxationPercentage: 5,
    errorFormula: 'full_plus_half_over_two_less_five_percent_of_typed_words',
    keyboardOptions: ['Kruti Dev', 'Mangal'], defaultKeyboard: null,
    keyboardPolicy: 'official notice names Krutidev or Mangal font; physical keyboard layout not specified',
    keyboardLockedAtStart: true, inputMode: 'screen-to-screen', backspaceRule: 'disabled',
    deleteAllowed: false, arrowKeysAllowed: false, pasteDisabled: true, retypeAllowed: true,
    retypePolicy: 'after completing the full passage, candidate may restart from beginning within the 10-minute test',
    errorHighlightingEnabled: false, wordHighlightingEnabled: false, autoScrollEnabled: false,
    scoringStrategy: 'rrb_ntpc_cbtst_v1', practiceOnly: false,
    warmupSeconds: 60, breakSeconds: 60,
    warmupTextStatus: 'simulator reuses the assigned passage for unscored warm-up; the official notice does not provide a separate practice passage',
    sourceUrl: 'https://www.rrbcdg.gov.in/uploads/2024/05-NTPCG/052024-CBTST_Instructions.pdf',
    corrigendumUrl: 'https://www.rrbcdg.gov.in/uploads/2024/05-NTPCG/052024NTPCG-CBTST-Corrigendum-5.pdf',
    sourceStatus: 'official_rrb_cen_05_2024_graduate_cbtst_instructions_verified'
  })
};

nativeProfiles.CAPF_DIRECT_2023_CRPF_HCM_EN = freezeProfile({
  code: 'CAPF_DIRECT_2023_CRPF_HCM_EN', family: 'CAPF', authority: 'Central Reserve Police Force',
  force: 'CRPF', post: 'Head Constable (Ministerial)',
  name: 'CRPF Direct Recruitment 2023 — HC(M) English', language: 'English',
  recruitmentCycle: 'CRPF HC(M)/ASI(Steno) Direct Recruitment 2023', profileVersion: 1,
  durationSeconds: null, minimumWpm: 35, errorAllowancePercentage: 5,
  excessErrorPenaltyWords: 10, errorFormula: 'one_word_error; five_percent_allowance; ten_words_deducted_per_excess_error',
  keyboardOptions: ['English (US)'], defaultKeyboard: 'English (US)',
  inputMode: 'screen-to-screen', backspaceRule: 'full', deleteAllowed: true,
  arrowKeysAllowed: true, pasteDisabled: true, retypeAllowed: false,
  errorHighlightingEnabled: false, wordHighlightingEnabled: false, autoScrollEnabled: false,
  scoringStrategy: 'capf_ldce_typing_v1', practiceOnly: true,
  qualificationStatus: 'timed_duration_not_verified_historical_profile_not_eligible_for_official_qualification',
  sourceUrl: 'https://rect.crpf.gov.in/Upload/Recruitment/182052023-191.pdf',
  sourceStatus: 'official_speed_and_error_rules_partially_verified_duration_not_verified'
});
nativeProfiles.CAPF_DIRECT_2023_CRPF_HCM_HI = freezeProfile({
  code: 'CAPF_DIRECT_2023_CRPF_HCM_HI', family: 'CAPF', authority: 'Central Reserve Police Force',
  force: 'CRPF', post: 'Head Constable (Ministerial)',
  name: 'CRPF Direct Recruitment 2023 — HC(M) Hindi', language: 'Hindi',
  recruitmentCycle: 'CRPF HC(M)/ASI(Steno) Direct Recruitment 2023', profileVersion: 1,
  durationSeconds: null, minimumWpm: 30, errorAllowancePercentage: 5,
  excessErrorPenaltyWords: 10, errorFormula: 'one_word_error; five_percent_allowance; ten_words_deducted_per_excess_error',
  keyboardOptions: ['Remington GAIL'], defaultKeyboard: 'Remington GAIL',
  keyboardPolicy: 'Remington Gail key layout with Mangal font required by CRPF notice',
  keyboardLockedAtStart: true, inputMode: 'screen-to-screen',
  backspaceRule: 'full', deleteAllowed: true, arrowKeysAllowed: true, pasteDisabled: true,
  retypeAllowed: false, errorHighlightingEnabled: false, wordHighlightingEnabled: false,
  autoScrollEnabled: false, scoringStrategy: 'capf_ldce_typing_v1', practiceOnly: true,
  qualificationStatus: 'timed_duration_not_verified_historical_profile_not_eligible_for_official_qualification',
  sourceUrl: 'https://rect.crpf.gov.in/Upload/Recruitment/182052023-191.pdf',
  sourceStatus: 'official_speed_and_error_rules_partially_verified_duration_not_verified'
});
// Direct-recruitment profiles cover all six approved CAPF forces, including Assam Rifles (AR).
const CAPF_DIRECT_2024_FORCES = [
  { force: 'BSF', post: 'Head Constable (Ministerial)' },
  { force: 'CRPF', post: 'Head Constable (Ministerial)' },
  { force: 'ITBP', post: 'Head Constable (Ministerial)' },
  { force: 'CISF', post: 'Head Constable (Ministerial)' },
  { force: 'SSB', post: 'Head Constable (Ministerial)' },
  { force: 'AR', post: 'Havildar (Clerk)' }
];

const CAPF_FORCE_PRESETS = Object.freeze({
  BSF: { passageFormats: ['continuous'], inputMode: 'paper-to-screen', inputModeOptions: ['paper-to-screen'], inputModeStatus: 'Paper-to-screen as specified in the supplied CAPF profile rules.', backspaceRule: 'disabled', backspaceStatus: 'Backspace disabled per the user-confirmed BSF setup.', deleteAllowed: false, arrowKeysAllowed: false, passageKeystrokes: { EN: { min: 1750, max: 2000 }, HI: { min: 1500, max: 1750 } } },
  CRPF: { inputMode: 'paper-to-screen', inputModeOptions: ['paper-to-screen'], inputModeStatus: 'Paper-to-screen as specified in the supplied CAPF profile rules.', backspaceRule: 'disabled', backspaceStatus: 'Backspace disabled in the supplied standard CRPF typing rules.', deleteAllowed: false, arrowKeysAllowed: false, passageKeystrokes: { EN: { min: 1750, max: 2000 }, HI: { min: 1500, max: 1750 } } },
  CISF: { inputMode: 'paper-to-screen', inputModeOptions: ['paper-to-screen'], inputModeStatus: 'Paper-to-screen as specified in the supplied CAPF profile rules.', backspaceRule: 'disabled', backspaceStatus: 'Backspace is disabled per the supplied CISF/ITBP force-specific rule.', deleteAllowed: false, arrowKeysAllowed: false, passageKeystrokes: { EN: { min: 1750, max: 2000 }, HI: { min: 1500, max: 1750 } } },
  ITBP: { inputMode: 'paper-to-screen', inputModeOptions: ['paper-to-screen'], inputModeStatus: 'Paper-to-screen as specified in the supplied CAPF profile rules.', backspaceRule: 'disabled', backspaceStatus: 'Backspace is disabled per the supplied ITBP profile rule.', deleteAllowed: false, arrowKeysAllowed: false, passageKeystrokes: { EN: { min: 1750, max: 2000 }, HI: { min: 1500, max: 1750 } } },
  SSB: { inputMode: 'paper-to-screen', inputModeOptions: ['paper-to-screen'], inputModeStatus: 'Paper-to-screen as specified in the supplied CAPF profile rules.', backspaceRule: 'full', backspaceStatus: 'Backspace is allowed under the user-supplied SSB profile rule.', deleteAllowed: false, arrowKeysAllowed: false, passageKeystrokes: { EN: { min: 1750, max: 2000 }, HI: { min: 1500, max: 1750 } } },
  AR: { inputMode: 'paper-to-screen', inputModeOptions: ['paper-to-screen'], inputModeStatus: 'Paper-to-screen as specified in the supplied CAPF profile rules.', backspaceRule: 'disabled', backspaceStatus: 'Backspace is disabled per the supplied Assam Rifles HCM force-specific rule.', deleteAllowed: false, arrowKeysAllowed: false, passageKeystrokes: { EN: { min: 1750, max: 2000 }, HI: { min: 1500, max: 1750 } } }
});

for (const { force, post } of CAPF_DIRECT_2024_FORCES) {
  const preset = CAPF_FORCE_PRESETS[force];
  for (const language of ['EN', 'HI']) {
    const hindi = language === 'HI';
    const code = 'CAPF_DIRECT_2024_' + force + '_' + (force === 'AR' ? 'HAV_CLERK' : 'HCM') + '_' + language;
    const keyboardOptions = !hindi
      ? ['English (US)']
      : force === 'CRPF'
        ? ['Mangal InScript', 'Remington GAIL', 'Kruti Dev 010']
        : ['Mangal InScript', 'Remington GAIL'];
    nativeProfiles[code] = freezeProfile({
      code, family: 'CAPF', authority: 'Border Security Force (nodal force) / ' + force,
      force, post, name: 'CAPF Direct Recruitment 2024 — ' + force + ' ' + post + ' ' + (hindi ? 'Hindi' : 'English'),
      language: hindi ? 'Hindi' : 'English', recruitmentCycle: 'CAPF Direct Recruitment 2024',
      profileVersion: 1, durationSeconds: 600, minimumWpm: hindi ? 30 : 35,
      minimumKeystrokesPerHour: hindi ? 9000 : 10500,
      speedBasis: 'typed_words_per_minute; 5 key depressions per word equivalent',
      targetPassageKeystrokes: preset.passageKeystrokes[language],
      errorAllowancePercentage: 5, excessErrorPenaltyWords: 10,
      errorClassificationStatus: 'one_whole_word_mistake_per_affected_word; half_mistakes_not_used',
      errorFormula: 'gross_typed_words_times_5_percent_ignored; each_excess_mistake_deducts_10_words',
      keyboardOptions, defaultKeyboard: hindi ? 'Mangal InScript' : 'English (US)',
      fontFamilyOptions: hindi ? ['mangal'] : ['times-new-roman'],
      defaultFontFamily: hindi ? 'mangal' : 'times-new-roman',
      fontFamilyLocked: true,
      keyboardPolicy: hindi
        ? force === 'CRPF'
          ? 'Mangal font with Inscript and Remington GAIL; Kruti Dev 010 is an additional CRPF option.'
          : 'Mangal font with Inscript and Remington GAIL options.'
        : 'English QWERTY keyboard.',
      passageFormats: preset.passageFormats || ['paragraph', 'continuous'],
      inputMode: preset.inputMode,
      inputModeOptions: preset.inputModeOptions || [preset.inputMode],
      inputModeStatus: preset.inputModeStatus,
      backspaceRule: preset.backspaceRule,
      backspaceStatus: preset.backspaceStatus,
      editingControlsStatus: 'Delete and arrow-key behaviour is not specified in the supplied force rules; both are disabled as simulator defaults.',
      passageWordTarget: hindi ? 300 : 350,
      passageSizeStatus: 'Approximate passage target from the supplied rules; not a hard disqualification gate.',
      deleteAllowed: preset.deleteAllowed,
      arrowKeysAllowed: preset.arrowKeysAllowed,
      currentWordLockOnSpace: preset.backspaceRule === 'word',
      pasteDisabled: true, retypeAllowed: false,
      errorHighlightingEnabled: false, wordHighlightingEnabled: false, autoScrollEnabled: false,
      scoringStrategy: 'capf_hcm_direct_typing_v1', practiceOnly: false,
      sourceUrl: 'https://rectt.bsf.gov.in/',
      sourceDocumentMirrorUrl: 'https://sarkaripower.com/wp-content/uploads/2024/06/CAPF-HC-Ministerial-and-ASI-Steno-Notification-2024.pdf',
      sourceStatus: 'common_2024_skill_test_speed_duration_and_error_rules_verified; force-specific controls and keyboard details are separately labelled where the supplied source is incomplete',
      qualificationStatus: 'qualifying_only_no_skill_test_marks'
    });
  }
}

// Joint CAPF HCM mode follows the nodal BSF engine, not the individual force presets.
for (const language of ['EN', 'HI']) {
  const hindi = language === 'HI';
  const code = 'CAPF_JOINT_HCM_' + language;
  nativeProfiles[code] = freezeProfile({
    code, family: 'CAPF', authority: 'BSF nodal force / CAPF joint recruitment',
    force: 'CAPF Joint', post: 'Head Constable (Ministerial)',
    name: 'CAPF Joint HCM — ' + (hindi ? 'Hindi' : 'English'),
    language: hindi ? 'Hindi' : 'English', recruitmentCycle: 'CAPF Joint HCM',
    profileVersion: 1, durationSeconds: 600, minimumWpm: hindi ? 30 : 35,
    minimumKeystrokesPerHour: hindi ? 9000 : 10500,
    targetPassageKeystrokes: hindi ? { min: 1500, max: 1750 } : { min: 1750, max: 2000 },
    errorAllowancePercentage: 5, excessErrorPenaltyWords: 10,
    errorClassificationStatus: 'whole_word_mistakes_only; half_mistakes_disabled',
    errorFormula: 'gross_typed_words_times_5_percent_ignored; each_excess_mistake_deducts_10_words',
    passageFormats: ['continuous'],
    keyboardOptions: hindi ? ['Mangal InScript', 'Remington GAIL'] : ['English (US)'],
    defaultKeyboard: hindi ? 'Mangal InScript' : 'English (US)',
    keyboardPolicy: hindi ? 'Mangal font with Inscript and Remington GAIL options.' : 'English QWERTY keyboard.',
    fontFamilyOptions: hindi ? ['mangal'] : ['times-new-roman'],
    defaultFontFamily: hindi ? 'mangal' : 'times-new-roman',
    fontFamilyLocked: true,
    inputMode: 'paper-to-screen',
    inputModeOptions: ['paper-to-screen'],
    inputModeStatus: 'Paper-to-screen under the BSF nodal-engine preset for joint CAPF HCM.',
    backspaceRule: 'disabled', backspaceStatus: 'Joint-specific Backspace mapping is not separately specified; disabled is the simulator default.',
    deleteAllowed: false, arrowKeysAllowed: false,
    editingControlsStatus: 'Delete and arrow-key behaviour is not specified; disabled as simulator defaults.',
    passageWordTarget: hindi ? 300 : 350,
    passageSizeStatus: 'Approximate common CAPF passage target; not a hard disqualification gate.',
    pasteDisabled: true, retypeAllowed: false,
    errorHighlightingEnabled: false, wordHighlightingEnabled: false, autoScrollEnabled: false,
    scoringStrategy: 'capf_hcm_direct_typing_v1', practiceOnly: false,
    sourceUrl: 'https://rectt.bsf.gov.in/',
    sourceDocumentMirrorUrl: 'https://sarkaripower.com/wp-content/uploads/2024/06/CAPF-HC-Ministerial-and-ASI-Steno-Notification-2024.pdf',
    sourceStatus: 'common_2024_speed_duration_and_5_percent_10_word_penalty_rules_verified; joint-specific input and editing controls are not separately specified',
    qualificationStatus: 'qualifying_only_no_skill_test_marks'
  });
}
nativeProfiles.RRB_NTPC_2024_CBTST_UG_EN = freezeProfile({
  code: 'RRB_NTPC_2024_CBTST_UG_EN', family: 'RAILWAY', authority: 'Railway Recruitment Boards',
  name: 'RRB NTPC CEN 06/2024 — CBTST Undergraduate English', language: 'English',
  recruitmentCycle: 'CEN 06/2024 Undergraduate', profileVersion: 1,
  durationSeconds: 600, minimumNetWpm: 30, minimumAttemptedWords: 300,
  minimumPassageWords: 300, passageWordTarget: 300, errorRelaxationPercentage: 5,
  errorFormula: 'full_plus_half_over_two_less_exact_five_percent_of_typed_words',
  errorClassificationStatus: 'official_special_instructions_state_full_and_half_mistakes; category mapping remains simulator guidance',
  keyboardOptions: ['English (US)'], defaultKeyboard: 'English (US)',
  inputMode: 'screen-to-screen', inputModeStatus: 'simulator default; official notice does not prescribe display mode',
  inputRestrictionsStatus: 'official notice prohibits editing tools; individual key-control mapping is simulator implementation',
  backspaceRule: 'disabled', deleteAllowed: false, arrowKeysAllowed: false,
  pasteDisabled: true, spellCheckDisabled: true, retypeAllowed: true,
  retypePolicy: 'after completing the full passage, candidate may restart from beginning within the 10-minute test',
  errorHighlightingEnabled: false, wordHighlightingEnabled: false, autoScrollEnabled: false,
  scoringStrategy: 'rrb_ntpc_cbtst_v1', practiceOnly: false,
  warmupSeconds: 60, breakSeconds: 30,
  warmupTextStatus: 'simulator reuses the assigned passage for unscored warm-up; the official notice does not provide a separate practice passage',
  sourceUrl: 'https://rrbguwahati.gov.in/documents/Special%20Instructions%20to%20CBTST%20CEN%2006-2024%206.2.2026.pdf',
  sourceStatus: 'official_rrb_cen_06_2024_undergraduate_cbtst_instructions_verified',
  currentCycleNote: 'This profile is specific to CEN 06/2024 undergraduate recruitment and must not be applied to other NTPC cycles.'
});
nativeProfiles.RRB_NTPC_2024_CBTST_UG_HI = freezeProfile({
  code: 'RRB_NTPC_2024_CBTST_UG_HI', family: 'RAILWAY', authority: 'Railway Recruitment Boards',
  name: 'RRB NTPC CEN 06/2024 — CBTST Undergraduate Hindi', language: 'Hindi',
  recruitmentCycle: 'CEN 06/2024 Undergraduate', profileVersion: 1,
  durationSeconds: 600, minimumNetWpm: 25, minimumAttemptedWords: 250,
  minimumPassageWords: 250, passageWordTarget: 250, errorRelaxationPercentage: 5,
  errorFormula: 'full_plus_half_over_two_less_exact_five_percent_of_typed_words',
  errorClassificationStatus: 'official_special_instructions_state_full_and_half_mistakes; category mapping remains simulator guidance',
  keyboardOptions: ['Kruti Dev', 'Mangal'], defaultKeyboard: null,
  keyboardPolicy: 'Official CEN 06/2024 notice permits Kruti Dev or Mangal font',
  keyboardLockedAtStart: true, inputMode: 'screen-to-screen',
  backspaceRule: 'disabled', deleteAllowed: false, arrowKeysAllowed: false,
  pasteDisabled: true, spellCheckDisabled: true, retypeAllowed: true,
  retypePolicy: 'after completing the full passage, candidate may restart from beginning within the 10-minute test',
  errorHighlightingEnabled: false, wordHighlightingEnabled: false, autoScrollEnabled: false,
  scoringStrategy: 'rrb_ntpc_cbtst_v1', practiceOnly: false,
  warmupSeconds: 60, breakSeconds: 30,
  warmupTextStatus: 'simulator reuses the assigned passage for unscored warm-up; the official notice does not provide a separate practice passage',
  sourceUrl: 'https://rrbguwahati.gov.in/documents/Special%20Instructions%20to%20CBTST%20CEN%2006-2024%206.2.2026.pdf',
  sourceStatus: 'official_rrb_cen_06_2024_undergraduate_cbtst_instructions_verified',
  currentCycleNote: 'This profile is specific to CEN 06/2024 undergraduate recruitment and must not be applied to other NTPC cycles.'
});
nativeProfiles.RRB_NTPC_2025_CBTST_EN = freezeProfile({
  code: 'RRB_NTPC_2025_CBTST_EN', family: 'RAILWAY', authority: 'Railway Recruitment Boards',
  name: 'RRB NTPC 2025 — CBTST English', language: 'English',
  recruitmentCycle: 'CEN 06/2025 Graduate and CEN 07/2025 Undergraduate',
  applicablePosts: ['Senior Clerk cum Typist','Junior Accounts Assistant cum Typist','Junior Clerk cum Typist','Accounts Clerk cum Typist'],
  profileVersion: 1, durationSeconds: 600, minimumNetWpm: 30,
  minimumAttemptedWords: 300, minimumPassageWords: 300, passageWordTarget: 300,
  requireFullPassageCompletion: true,
  errorRelaxationPercentage: 5,
  errorFormula: 'full_plus_half_over_two_less_exact_five_percent_of_typed_words',
  errorClassificationStatus: 'special_instructions_state_full_and_half_mistakes_but_do_not_enumerate_categories; simulator_category_mapping_is_practice_only',
  keyboardOptions: ['English (US)'], defaultKeyboard: 'English (US)',
  languageChoiceLocked: true, inputMode: 'screen-to-screen',
  inputModeStatus: 'simulator_default_not_prescribed_in_rrb_special_instructions',
  backspaceRule: 'disabled', deleteAllowed: false, arrowKeysAllowed: false,
  pasteDisabled: true, spellCheckDisabled: true, retypeAllowed: true,
  retypePolicy: 'after completing the full passage, candidate may restart from beginning within the 10-minute test',
  errorHighlightingEnabled: false, wordHighlightingEnabled: false, autoScrollEnabled: false,
  scoringStrategy: 'rrb_ntpc_cbtst_v1',
  warmupSeconds: 60, breakSeconds: 300,
  warmupTextStatus: 'simulator reuses the assigned passage for unscored warm-up; the official notice does not provide a separate practice passage',
  sourceUrl: 'https://www.rrbcdg.gov.in/',
  specialInstructionsMirrorUrl: 'https://files.govtjobsalert.in/2026/11/rrb-ntpc-ug-cbtst-notice-2026-language-selection-exemption-certificate-upload-special-instructions-cen-07-2025-corrigendum-5.pdf',
  sourceStatus: 'official_cycle_thresholds_verified; CBTST_special_instructions_copy_mirrored_primary_download_url_not_verified',
  practiceOnly: true,
  currentCycleNote: 'This profile is specific to the 2025 NTPC recruitment cycle and must not be applied automatically to a later CEN without checking its own CBTST notice.'
});
nativeProfiles.RRB_NTPC_2025_CBTST_HI = freezeProfile({
  code: 'RRB_NTPC_2025_CBTST_HI', family: 'RAILWAY', authority: 'Railway Recruitment Boards',
  name: 'RRB NTPC 2025 — CBTST Hindi', language: 'Hindi',
  recruitmentCycle: 'CEN 06/2025 Graduate and CEN 07/2025 Undergraduate',
  applicablePosts: ['Senior Clerk cum Typist','Junior Accounts Assistant cum Typist','Junior Clerk cum Typist','Accounts Clerk cum Typist'],
  profileVersion: 1, durationSeconds: 600, minimumNetWpm: 25,
  minimumAttemptedWords: 250, minimumPassageWords: 250, passageWordTarget: 250,
  requireFullPassageCompletion: true,
  errorRelaxationPercentage: 5,
  errorFormula: 'full_plus_half_over_two_less_exact_five_percent_of_typed_words',
  errorClassificationStatus: 'special_instructions_state_full_and_half_mistakes_but_do_not_enumerate_categories; simulator_category_mapping_is_practice_only',
  keyboardOptions: ['Kruti Dev', 'Mangal'], defaultKeyboard: null,
  keyboardPolicy: 'CEN 06/2025 detailed notice provides Kruti Dev and Mangal fonts',
  languageChoiceLocked: true, keyboardLockedAtStart: true,
  inputMode: 'screen-to-screen', inputModeStatus: 'simulator_default_not_prescribed_in_rrb_special_instructions',
  inputRestrictionsStatus: 'official notice prohibits editing tools; individual key-control mapping is simulator implementation',
  backspaceRule: 'disabled', deleteAllowed: false, arrowKeysAllowed: false,
  pasteDisabled: true, spellCheckDisabled: true, retypeAllowed: true,
  retypePolicy: 'after completing the full passage, candidate may restart from beginning within the 10-minute test',
  errorHighlightingEnabled: false, wordHighlightingEnabled: false, autoScrollEnabled: false,
  scoringStrategy: 'rrb_ntpc_cbtst_v1',
  warmupSeconds: 60, breakSeconds: 300,
  warmupTextStatus: 'simulator reuses the assigned passage for unscored warm-up; the official notice does not provide a separate practice passage',
  sourceUrl: 'https://www.rrbcdg.gov.in/',
  specialInstructionsMirrorUrl: 'https://files.govtjobsalert.in/2026/11/rrb-ntpc-ug-cbtst-notice-2026-language-selection-exemption-certificate-upload-special-instructions-cen-07-2025-corrigendum-5.pdf',
  sourceStatus: 'official_cycle_thresholds_verified; CBTST_special_instructions_copy_mirrored_primary_download_url_not_verified',
  practiceOnly: true,
  currentCycleNote: 'This profile is specific to the 2025 NTPC recruitment cycle and must not be applied automatically to a later CEN without checking its own CBTST notice.'
});
// Cycle-specific NTPC 2025 profiles. The CEN 06/2025 and CEN 07/2025
// special-instruction text is currently available through secondary copies;
// keep these profiles practice-only until the primary RRB-hosted notices are linked.
for (const [baseCode, cycleCode, cycleName, posts, mirrorUrl, sourceStatus] of [
  ['RRB_NTPC_2025_CBTST_EN','RRB_NTPC_2025_CEN06_CBTST_EN','CEN 06/2025 Graduate',['Senior Clerk cum Typist','Junior Accounts Assistant cum Typist'],'https://www.sarkari.space/news/rrb-ntpc-graduate-2025-typing-instructions-and-cbtst-guidelines-released/','CEN06_2025_official_instruction_content_reproduced_in_secondary_report_primary_notice_not_located'],
  ['RRB_NTPC_2025_CBTST_HI','RRB_NTPC_2025_CEN06_CBTST_HI','CEN 06/2025 Graduate',['Senior Clerk cum Typist','Junior Accounts Assistant cum Typist'],'https://www.sarkari.space/news/rrb-ntpc-graduate-2025-typing-instructions-and-cbtst-guidelines-released/','CEN06_2025_official_instruction_content_reproduced_in_secondary_report_primary_notice_not_located'],
  ['RRB_NTPC_2025_CBTST_EN','RRB_NTPC_2025_CEN07_CBTST_EN','CEN 07/2025 Undergraduate',['Junior Clerk cum Typist','Accounts Clerk cum Typist'],'https://files.govtjobsalert.in/2026/11/rrb-ntpc-ug-cbtst-notice-2026-language-selection-exemption-certificate-upload-special-instructions-cen-07-2025-corrigendum-5.pdf','CEN07_2025_official_notice_text_verified_from_mirror_primary_RRB_download_not_located'],
  ['RRB_NTPC_2025_CBTST_HI','RRB_NTPC_2025_CEN07_CBTST_HI','CEN 07/2025 Undergraduate',['Junior Clerk cum Typist','Accounts Clerk cum Typist'],'https://files.govtjobsalert.in/2026/11/rrb-ntpc-ug-cbtst-notice-2026-language-selection-exemption-certificate-upload-special-instructions-cen-07-2025-corrigendum-5.pdf','CEN07_2025_official_notice_text_verified_from_mirror_primary_RRB_download_not_located']
]) {
  const base = nativeProfiles[baseCode];
  nativeProfiles[cycleCode] = freezeProfile({
    ...base,
    code: cycleCode,
    name: 'RRB NTPC ' + cycleName + ' — CBTST ' + base.language,
    recruitmentCycle: cycleName,
    applicablePosts: posts,
    requireFullPassageCompletion: false,
    practiceOnly: true,
    sourceUrl: 'https://www.rrbcdg.gov.in/',
    specialInstructionsMirrorUrl: mirrorUrl,
    sourceStatus,
    currentCycleNote: 'Cycle-specific profile. Practice only until the primary RRB-hosted special-instruction notice is verified; do not apply this configuration to another CEN.'
  });
}
// Keep the earlier combined codes only as inactive compatibility aliases; never select
// them for new passage creation or qualification.
for (const code of ['RRB_NTPC_2025_CBTST_EN','RRB_NTPC_2025_CBTST_HI']) {
  nativeProfiles[code] = freezeProfile({
    ...nativeProfiles[code],
    practiceOnly: true,
    sourceStatus: 'deprecated_combined_cycle_alias_use_CEN06_or_CEN07_profile',
    currentCycleNote: 'Deprecated compatibility alias. Use the separate CEN 06/2025 or CEN 07/2025 profile.'
  });
}

// Separate accommodation-specific codes make the longer official session duration explicit.
for (const [baseCode, scribeCode, durationSeconds] of [
  ['SSC_CHSL_2026_LDC_JSA_EN', 'SSC_CHSL_2026_LDC_JSA_EN_SCRIBE', 900],
  ['SSC_CHSL_2026_LDC_JSA_HI', 'SSC_CHSL_2026_LDC_JSA_HI_SCRIBE', 900],
  ['SSC_CHSL_2026_DEO_EN', 'SSC_CHSL_2026_DEO_EN_SCRIBE', 1200],
  ['SSC_CHSL_2026_DEO_A_EN', 'SSC_CHSL_2026_DEO_A_EN_SCRIBE', 1200]
]) {
  const base = nativeProfiles[baseCode];
  nativeProfiles[scribeCode] = freezeProfile({
    ...base,
    code: scribeCode,
    name: base.name + ' — eligible scribe accommodation',
    durationSeconds,
    scribeAccommodation: true,
    eligibilityRequired: true,
    sourceStatus: base.sourceStatus + '; official_compensatory_time_profile'
  });
}
const CAPF_FORCES = []; // Departmental LDCE profiles are outside the supplied document scope.
for (const force of CAPF_FORCES) {
  for (const language of ['EN', 'HI']) {
    const hindi = language === 'HI';
    const code = 'CAPF_LDCE_2024_' + force + '_HCM_' + language;
    nativeProfiles[code] = freezeProfile({
      code, family: 'CAPF', authority: 'Ministry of Home Affairs / BSF nodal force',
      force, post: 'Head Constable (Ministerial / Combatant Ministerial)',
      name: 'CAPF LDCE 2024 — ' + force + ' HC(M) ' + (hindi ? 'Hindi' : 'English'),
      language: hindi ? 'Hindi' : 'English', recruitmentCycle: 'CAPF Departmental LDCE 2024',
      profileVersion: 1, durationSeconds: 600, minimumWpm: hindi ? 30 : 35,
      speedBasis: 'typed_words_per_minute', errorAllowancePercentage: 10,
      excessErrorPenaltyWords: 10,
      errorClassificationStatus: 'whole_word_mistakes_only; no_half_mistake_classification',
      errorFormula: 'one_word_error; ten_percent_allowance; ten_words_deducted_per_excess_error',
      keyboardOptions: hindi ? ['Mangal InScript'] : ['English (US)'],
      defaultKeyboard: hindi ? 'Mangal InScript' : 'English (US)',
      keyboardPolicy: hindi ? 'Mangal Inscript font specified by common LDCE notice' : 'English layout not further specified',
      keyboardLockedAtStart: true, inputMode: 'screen-to-screen', inputModeStatus: 'simulator_default_not_prescribed_in_capf_notice',
      inputRestrictionsStatus: 'official_editing_and_navigation_controls_not_verified; configured values are simulator defaults only',
      backspaceRule: 'full', deleteAllowed: true, arrowKeysAllowed: true, pasteDisabled: true,
      retypeAllowed: false, errorHighlightingEnabled: false,
      wordHighlightingEnabled: false, autoScrollEnabled: false,
      scoringStrategy: 'capf_ldce_typing_v1', practiceOnly: false,
      sourceUrl: 'https://www.itbpolice.nic.in/Home/DownloadNotification/83',
      sourceStatus: force === 'SSB'
        ? 'common_official_rules_verified_but_zero_ssb_hcm_vacancies_in_2024_ldce'
        : 'common_official_rules_verified_cycle_specific'
    });
  }
}

// Joint CAPF HCM profiles share the verified timing, speed and excess-error
// formula. They remain practice-only until a force is selected because the
// joint record does not resolve the force-specific Backspace exception.
for (const language of ['EN', 'HI']) {
  const hindi = language === 'HI';
  const code = 'CAPF_JOINT_HCM_' + language;
  nativeProfiles[code] = freezeProfile({
    code,
    family: 'CAPF',
    authority: 'Central Armed Police Forces — Joint HCM',
    force: 'Joint CAPF',
    post: 'Head Constable (Ministerial)',
    name: 'CAPF Joint Recruitment — HCM ' + (hindi ? 'Hindi' : 'English'),
    language: hindi ? 'Hindi' : 'English',
    recruitmentCycle: 'CAPF Joint HCM Recruitment',
    profileVersion: 1,
    durationSeconds: 600,
    minimumWpm: hindi ? 30 : 35,
    minimumKeystrokesPerHour: hindi ? 9000 : 10500,
    speedBasis: 'typed_words_per_minute; 5 key depressions per word equivalent',
    targetPassageKeystrokes: hindi ? { min: 1500, max: 1750 } : { min: 1750, max: 2000 },
    errorAllowancePercentage: 5,
    excessErrorPenaltyWords: 10,
    errorClassificationStatus: 'one_whole_word_mistake_per_affected_word; half_mistakes_not_used',
    errorFormula: 'gross_typed_words_times_5_percent_ignored; each_excess_mistake_deducts_10_words',
    keyboardOptions: hindi ? ['Mangal InScript', 'Remington GAIL'] : ['English (US)'],
    defaultKeyboard: hindi ? 'Mangal InScript' : 'English (US)',
    keyboardPolicy: hindi ? 'Mangal font with Inscript and Remington GAIL options.' : 'English QWERTY keyboard.',
    fontFamilyOptions: hindi ? ['mangal'] : ['times-new-roman'],
    defaultFontFamily: hindi ? 'mangal' : 'times-new-roman',
    fontFamilyLocked: true,
    keyboardLockedAtStart: true,
    languageChoiceLocked: true,
    passageFormats: ['continuous'],
    inputMode: 'paper-to-screen',
    inputModeOptions: ['paper-to-screen'],
    inputModeStatus: 'Paper-to-screen is the common CAPF HCM practice presentation.',
    backspaceRule: 'disabled',
    backspaceStatus: 'Conservative joint-profile default; force-specific SSB Backspace permission is not inferred.',
    deleteAllowed: false,
    arrowKeysAllowed: false,
    pasteDisabled: true,
    retypeAllowed: false,
    editingControlsStatus: 'Joint profile uses conservative editing restrictions; select a force-specific profile for the SSB Backspace exception.',
    errorHighlightingEnabled: false,
    wordHighlightingEnabled: false,
    autoScrollEnabled: false,
    scoringStrategy: 'capf_joint_hcm_v1',
    practiceOnly: true,
    qualificationStatus: 'Practice only until a force-specific profile is selected and its editing controls are confirmed.',
    sourceStatus: 'common CAPF HCM timing, speed and excess-error rules are configured; force-specific editing controls remain unresolved.'
  });
}

export const APPROVED_NATIVE_EXAM_PROFILE_CODES = Object.freeze([
  'SSC_CHSL_2026_LDC_JSA_EN',
  'SSC_CHSL_2026_LDC_JSA_HI',
  'SSC_CHSL_2026_DEO_EN',
  'SSC_CHSL_2026_DEO_A_EN',
  'SSC_CGL_2026_DEST_EN',
  'RRB_NTPC_2025_CEN06_CBTST_EN',
  'RRB_NTPC_2025_CEN06_CBTST_HI',
  'RRB_NTPC_2025_CEN07_CBTST_EN',
  'RRB_NTPC_2025_CEN07_CBTST_HI',
  'CAPF_DIRECT_2024_BSF_HCM_EN',
  'CAPF_DIRECT_2024_BSF_HCM_HI',
  'CAPF_DIRECT_2024_CRPF_HCM_EN',
  'CAPF_DIRECT_2024_CRPF_HCM_HI',
  'CAPF_DIRECT_2024_ITBP_HCM_EN',
  'CAPF_DIRECT_2024_ITBP_HCM_HI',
  'CAPF_DIRECT_2024_CISF_HCM_EN',
  'CAPF_DIRECT_2024_CISF_HCM_HI',
  'CAPF_DIRECT_2024_SSB_HCM_EN',
  'CAPF_DIRECT_2024_SSB_HCM_HI',
  'CAPF_DIRECT_2024_AR_HAV_CLERK_EN',
  'CAPF_DIRECT_2024_AR_HAV_CLERK_HI',
  'CAPF_JOINT_HCM_EN',
  'CAPF_JOINT_HCM_HI'
]);

export const NATIVE_EXAM_PROFILES = Object.freeze(Object.fromEntries(
  APPROVED_NATIVE_EXAM_PROFILE_CODES
    .filter(code => nativeProfiles[code])
    .map(code => [code, Object.freeze(nativeProfiles[code])])
));

export function isApprovedNativeExamProfileCode(examOrCode) {
  const exam = examOrCode && typeof examOrCode === 'object' ? examOrCode : null;
  const code = String(exam ? (exam.code ?? exam.exam_code ?? '') : (examOrCode ?? '')).trim().toUpperCase();
  return APPROVED_NATIVE_EXAM_PROFILE_CODES.includes(code);
}

// Historical profiles remain available to result reconstruction only. Public/admin
// availability is controlled separately by isApprovedNativeExamProfileCode().
export function getNativeExamProfile(examOrCode) {
  const exam = examOrCode && typeof examOrCode === 'object' ? examOrCode : null;
  const code = String(exam ? (exam.code ?? exam.exam_code ?? '') : (examOrCode ?? '')).trim().toUpperCase();
  const base = nativeProfiles[code];
  if (!base) return null;
  let stored = exam?.profile_configuration ?? exam?.exam_profile_configuration ?? {};
  if (typeof stored === 'string') {
    try { stored = JSON.parse(stored); } catch { stored = {}; }
  }
  const override = stored && typeof stored === 'object' && !Array.isArray(stored)
    && stored.native_exam_config && typeof stored.native_exam_config === 'object' && !Array.isArray(stored.native_exam_config)
    ? stored.native_exam_config : {};
  // Identity, provenance and profile-specific input choices remain code-owned.
  // Administrators may narrow an approved choice list, but cannot introduce a
  // keyboard/font that is not declared for this exact exam profile.
  const allowedKeyboardOptions = Array.isArray(base.keyboardOptions) ? base.keyboardOptions : [];
  const requestedKeyboardOptions = override.keyboardOptions;
  const keyboardOverrideValid = requestedKeyboardOptions === undefined || (
    Array.isArray(requestedKeyboardOptions) &&
    (allowedKeyboardOptions.length === 0
      ? requestedKeyboardOptions.length === 0
      : requestedKeyboardOptions.length > 0 &&
        requestedKeyboardOptions.every(value => allowedKeyboardOptions.includes(value)))
  );
  const keyboardOptions = keyboardOverrideValid && Array.isArray(requestedKeyboardOptions)
    ? requestedKeyboardOptions
    : allowedKeyboardOptions;
  const requestedDefaultKeyboard = override.defaultKeyboard;
  const defaultKeyboardValid = requestedDefaultKeyboard === undefined ||
    requestedDefaultKeyboard === null ||
    keyboardOptions.includes(requestedDefaultKeyboard);
  const fallbackDefaultKeyboard = base.defaultKeyboard && keyboardOptions.includes(base.defaultKeyboard)
    ? base.defaultKeyboard
    : keyboardOptions[0] ?? null;
  const defaultKeyboard = requestedDefaultKeyboard === undefined
    ? fallbackDefaultKeyboard
    : defaultKeyboardValid ? requestedDefaultKeyboard : fallbackDefaultKeyboard;

  // Input modes are code-owned choices. Stored configuration may narrow a
  // profile's permitted modes, but it must never introduce a mode that the
  // underlying recruitment profile does not allow.
  const allowedInputModeOptions = Array.isArray(base.inputModeOptions) && base.inputModeOptions.length
    ? base.inputModeOptions
    : [base.inputMode || 'screen-to-screen'];
  const requestedInputModeOptions = override.inputModeOptions;
  const inputModeOptionsOverrideValid = requestedInputModeOptions === undefined || (
    Array.isArray(requestedInputModeOptions) &&
    requestedInputModeOptions.length > 0 &&
    requestedInputModeOptions.every(value => allowedInputModeOptions.includes(value))
  );
  const inputModeOptions = inputModeOptionsOverrideValid && Array.isArray(requestedInputModeOptions)
    ? requestedInputModeOptions
    : allowedInputModeOptions;
  const requestedInputMode = override.inputMode;
  const inputModeValid = requestedInputMode === undefined || allowedInputModeOptions.includes(requestedInputMode);
  const fallbackInputMode = inputModeOptions.includes(base.inputMode)
    ? base.inputMode
    : inputModeOptions[0];
  const inputMode = requestedInputMode !== undefined && inputModeValid && inputModeOptions.includes(requestedInputMode)
    ? requestedInputMode
    : fallbackInputMode;

  const allowedFontFamilyOptions = Array.isArray(base.fontFamilyOptions) ? base.fontFamilyOptions : [];
  const requestedFontFamilyOptions = override.fontFamilyOptions;
  const fontFamilyOverrideValid = requestedFontFamilyOptions === undefined || (
    Array.isArray(requestedFontFamilyOptions) &&
    (allowedFontFamilyOptions.length === 0
      ? requestedFontFamilyOptions.length === 0
      : requestedFontFamilyOptions.length > 0 &&
        requestedFontFamilyOptions.every(value => allowedFontFamilyOptions.includes(value)))
  );
  const fontFamilyOptions = fontFamilyOverrideValid && Array.isArray(requestedFontFamilyOptions)
    ? requestedFontFamilyOptions
    : allowedFontFamilyOptions;
  const requestedDefaultFontFamily = override.defaultFontFamily;
  const defaultFontFamilyValid = requestedDefaultFontFamily === undefined ||
    requestedDefaultFontFamily === null ||
    fontFamilyOptions.includes(requestedDefaultFontFamily);
  const fallbackDefaultFontFamily = base.defaultFontFamily && fontFamilyOptions.includes(base.defaultFontFamily)
    ? base.defaultFontFamily
    : fontFamilyOptions[0] ?? null;
  const defaultFontFamily = requestedDefaultFontFamily === undefined
    ? fallbackDefaultFontFamily
    : defaultFontFamilyValid ? requestedDefaultFontFamily : fallbackDefaultFontFamily;
  const allowedCategoryLimits = base.errorLimitsByCategory && typeof base.errorLimitsByCategory === 'object'
    ? base.errorLimitsByCategory : null;
  const requestedCategoryLimits = override.errorLimitsByCategory;
  const categoryLimitsOverrideValid = requestedCategoryLimits === undefined || (
    allowedCategoryLimits !== null && requestedCategoryLimits !== null &&
    typeof requestedCategoryLimits === 'object' && !Array.isArray(requestedCategoryLimits) &&
    Object.entries(requestedCategoryLimits).every(([category, value]) =>
      Object.hasOwn(allowedCategoryLimits, category) && Number.isFinite(Number(value)) && Number(value) >= 0 && Number(value) <= 100)
  );
  const errorLimitsByCategory = allowedCategoryLimits
    ? Object.freeze({ ...allowedCategoryLimits, ...(categoryLimitsOverrideValid && requestedCategoryLimits ? requestedCategoryLimits : {}) })
    : undefined;
  const boundedNumberOverride = (key, min, max, integer = false) => {
    const value = override[key];
    if (value === undefined) return base[key];
    const numeric = Number(value);
    return Number.isFinite(numeric) && numeric >= min && numeric <= max && (!integer || Number.isInteger(numeric))
      ? numeric
      : base[key];
  };
  const errorAllowancePercentage = boundedNumberOverride('errorAllowancePercentage', 0, 100);
  const errorRelaxationPercentage = boundedNumberOverride('errorRelaxationPercentage', 0, 100);
  const excessErrorPenaltyWords = boundedNumberOverride('excessErrorPenaltyWords', 0, 1000, true);
  const scoringOverridesValid = ['errorAllowancePercentage', 'errorRelaxationPercentage', 'excessErrorPenaltyWords'].every(key => {
    if (override[key] === undefined) return true;
    const value = Number(override[key]);
    return Number.isFinite(value) && value >= 0 && value <= (key === 'excessErrorPenaltyWords' ? 1000 : 100) &&
      (key !== 'excessErrorPenaltyWords' || Number.isInteger(value));
  });
  const editingControlsOverrideValid = [
    'backspaceRule', 'backspaceAllowed', 'deleteAllowed',
    'arrowKeysAllowed', 'pasteDisabled', 'retypeAllowed'
  ].every(key => override[key] === undefined || override[key] === base[key]);
  const inputChoiceOverridesValid = keyboardOverrideValid && defaultKeyboardValid &&
    fontFamilyOverrideValid && defaultFontFamilyValid && categoryLimitsOverrideValid &&
    inputModeOptionsOverrideValid && inputModeValid && scoringOverridesValid &&
    editingControlsOverrideValid;

  return Object.freeze({
    ...base,
    ...override,
    code: base.code,
    family: base.family,
    authority: base.authority,
    language: base.language,
    recruitmentCycle: base.recruitmentCycle,
    profileVersion: base.profileVersion,
    scoringStrategy: base.scoringStrategy,
    errorFormula: base.errorFormula,
    // Exam editing restrictions are code-owned. Stored admin settings cannot
    // unlock controls or enable retyping against the approved profile rules.
    backspaceRule: base.backspaceRule,
    backspaceAllowed: base.backspaceAllowed,
    deleteAllowed: base.deleteAllowed,
    arrowKeysAllowed: base.arrowKeysAllowed,
    pasteDisabled: base.pasteDisabled,
    retypeAllowed: base.retypeAllowed,
    errorLimitsByCategory,
    sourceUrl: base.sourceUrl,
    sourceStatus: base.sourceStatus,
    keyboardPolicy: base.keyboardPolicy,
    inputMode,
    inputModeOptions: Object.freeze([...inputModeOptions]),
    errorAllowancePercentage,
    errorRelaxationPercentage,
    excessErrorPenaltyWords,
    ...(errorLimitsByCategory ? { errorLimitsByCategory } : {}),
    fontFamilyLocked: base.fontFamilyLocked === true ? true : override.fontFamilyLocked ?? base.fontFamilyLocked,
    keyboardOptions: Object.freeze([...keyboardOptions]),
    defaultKeyboard,
    fontFamilyOptions: Object.freeze([...fontFamilyOptions]),
    defaultFontFamily,
    keyboardLockedAtStart: base.keyboardLockedAtStart === true ? true : override.keyboardLockedAtStart ?? base.keyboardLockedAtStart,
    languageChoiceLocked: base.languageChoiceLocked === true ? true : override.languageChoiceLocked ?? base.languageChoiceLocked,
    requireFullPassageCompletion: base.requireFullPassageCompletion === true || override.requireFullPassageCompletion === true,
    practiceOnly: base.practiceOnly === true || override.practiceOnly === true || !inputChoiceOverridesValid
  });
}

function countsOf(analysis) {
  const rows = Array.isArray(analysis?.rows) ? analysis.rows : [];
  const stats = analysis?.wordStats || {};
  const summary = analysis?.summary || {};
  const spelling = Math.max(0, Number(stats.spellingErrors) || 0);
  const full = Math.max(0, Number(summary.fullMistakes) || rows.filter(row => ['wrong', 'missing', 'extra'].includes(row.status)).length);
  const half = Math.max(0, Number(summary.halfMistakes) || rows.filter(row => row.status === 'partial').length);
  return {
    referenceWords: Math.max(0, Number(stats.referenceWords) || 0),
    typedWords: Math.max(0, Number(stats.typedWords) || 0),
    unattemptedWords: Math.max(0, Number(stats.unattemptedWords) || 0),
    fullErrors: full + spelling,
    halfErrors: Math.max(0, half - spelling),
    affectedWords: Math.max(0, Number(summary.wordErrorCount) || rows.filter(row => row.status !== 'correct').length),
    correctStrokes: Math.max(0, Number(analysis?.characterStats?.correctStrokes ?? analysis?.characterStats?.correctCharacters) || 0)
  };
}

function errorPercentage(fullErrors, halfErrors, denominator) {
  return Number(((fullErrors + halfErrors / 2) / Math.max(1, denominator) * 100).toFixed(2));
}

function categoryLimit(profile, category) {
  const normalized = String(category || '').trim().toUpperCase().replace(/_/g, '-');
  if (!normalized) return null;
  const value = profile.errorLimitsByCategory?.[normalized] ?? profile.maximumErrorPercentage;
  return value == null ? null : Number(value);
}

export function validateNativeExamPassage(examOrCode, content, format) {
  const profile = getNativeExamProfile(examOrCode);
  if (!profile) return null;
  const text = String(content ?? '');
  const words = text.trim() ? text.trim().split(/\s+/u).length : 0;
  if (!profile.passageFormats.includes(String(format ?? '').toLowerCase())) {
    return profile.name + ' supports only ' + profile.passageFormats.join(' or ') + ' passage formatting.';
  }
  if (profile.minimumPassageWords && words < profile.minimumPassageWords) {
    return profile.name + ' requires at least ' + profile.minimumPassageWords + ' passage words; received ' + words + '.';
  }
  return null;
}

function sscMistakeCounts(analysis, counts, denominator = counts.referenceWords || counts.typedWords, includeUnattemptedTail = true) {
  const combinedCasePunctuationErrors = Array.isArray(analysis?.rows)
    ? analysis.rows.filter(row => row.errorType === 'case-and-punctuation').length
    : 0;
  const fullErrors = counts.fullErrors + (includeUnattemptedTail ? counts.unattemptedWords : 0);
  const halfErrors = Math.max(0, counts.halfErrors) + combinedCasePunctuationErrors;
  return {
    fullErrors,
    halfErrors,
    totalErrors: fullErrors + halfErrors / 2,
    errorPercentage: errorPercentage(fullErrors, halfErrors, denominator)
  };
}

export function evaluateNativeExamTyping({ analysis, typedText, durationSeconds, profile, candidateCategory = null, fullPassageCompleted }) {
  if (!profile || !analysis) throw new TypeError('Native examination scoring requires a profile and typing analysis.');
  const duration = Number(durationSeconds ?? profile.durationSeconds);
  if (!Number.isFinite(duration) || duration <= 0) throw new RangeError('Native examination duration must be positive.');
  const minutes = duration / 60;
  const counts = countsOf(analysis);
  const typedKeystrokes = countKeystrokes(String(typedText ?? ''));
  let grossWPM = Number((counts.typedWords / minutes).toFixed(2));
  const category = String(candidateCategory || '').trim().toUpperCase().replace(/_/g, '-');
  let netWPM = grossWPM;
  let accuracy = 0;
  let errorPercentageValue = 0;
  let maximumErrorPercentage = null;
  let errorCount = counts.affectedWords;
  let scoredFullMistakes = counts.fullErrors;
  let scoredHalfMistakes = counts.halfErrors;
  let speedGateMet = false;
  let errorGateMet = true;
  let minimumWordsMet = counts.typedWords >= (profile.minimumAttemptedWords || 1);
  const passageCompleted = typeof fullPassageCompleted === 'boolean' ? fullPassageCompleted : counts.unattemptedWords === 0;
  let qualified = false;
  let correctKeystrokesPerHour = null;
  let minimumKeystrokes = null;
  let keystrokeGateMet = null;
  let errorAllowancePercentage = null;
  let ignoredErrors = null;
  let excessErrors = null;
  let penaltyWords = null;
  let rawErrors = null;
  let requiredSpeed = profile.minimumWpm ?? profile.minimumNetWpm ?? null;

  if (profile.scoringStrategy === 'ssc_chsl_2026_typing_v1') {
    correctKeystrokesPerHour = Number((counts.correctStrokes / minutes * 60).toFixed(2));
    grossWPM = Number((typedKeystrokes / (5 * minutes)).toFixed(2));
    netWPM = Number((correctKeystrokesPerHour / 300).toFixed(2));
    const sscErrors = sscMistakeCounts(analysis, counts);
    scoredFullMistakes = sscErrors.fullErrors;
    scoredHalfMistakes = sscErrors.halfErrors;
    errorCount = sscErrors.totalErrors;
    errorPercentageValue = sscErrors.errorPercentage;
    accuracy = Number(Math.max(0, 100 - errorPercentageValue).toFixed(2));
    speedGateMet = correctKeystrokesPerHour >= profile.minimumKeystrokesPerHour;
    qualified = speedGateMet;
    requiredSpeed = profile.minimumKeystrokesPerHour;
  } else if (profile.scoringStrategy === 'ssc_typing_error_percentage_v1') {
    correctKeystrokesPerHour = Number((counts.correctStrokes / minutes * 60).toFixed(2));
    grossWPM = Number((typedKeystrokes / (5 * minutes)).toFixed(2));
    netWPM = Number((correctKeystrokesPerHour / 300).toFixed(2));
    const sscErrors = sscMistakeCounts(analysis, counts);
    scoredFullMistakes = sscErrors.fullErrors;
    scoredHalfMistakes = sscErrors.halfErrors;
    errorCount = sscErrors.totalErrors;
    errorPercentageValue = sscErrors.errorPercentage;
    const limit = categoryLimit(profile, category);
    maximumErrorPercentage = limit;
    errorGateMet = limit !== null && errorPercentageValue <= limit;
    speedGateMet = correctKeystrokesPerHour >= profile.minimumKeystrokesPerHour;
    accuracy = Number(Math.max(0, 100 - errorPercentageValue).toFixed(2));
    qualified = minimumWordsMet && speedGateMet && errorGateMet;
    requiredSpeed = profile.minimumWpm;
  } else if (profile.scoringStrategy === 'ssc_cgl_dest_practice_only_v1') {
    const sscErrors = sscMistakeCounts(analysis, counts, counts.typedWords || counts.referenceWords, false);
    scoredFullMistakes = sscErrors.fullErrors;
    scoredHalfMistakes = sscErrors.halfErrors;
    errorCount = sscErrors.totalErrors;
    errorPercentageValue = sscErrors.errorPercentage;
    maximumErrorPercentage = profile.errorLimitsByCategory ? (category ? (profile.errorLimitsByCategory[category] ?? profile.maximumErrorPercentage ?? null) : (profile.maximumErrorPercentage ?? null)) : profile.maximumErrorPercentage ?? null;
    errorGateMet = maximumErrorPercentage === null || errorPercentageValue <= maximumErrorPercentage;
    accuracy = Number(Math.max(0, 100 - errorPercentageValue).toFixed(2));
    correctKeystrokesPerHour = Number((counts.correctStrokes / minutes * 60).toFixed(2));
    netWPM = Number((correctKeystrokesPerHour / 300).toFixed(2));
    minimumWordsMet = counts.typedWords > 0;
    speedGateMet = false;
    qualified = false;
    errorCount = sscErrors.totalErrors;
    requiredSpeed = null;
  } else if (profile.scoringStrategy === 'ssc_deo_keystroke_error_percentage_v1' || profile.scoringStrategy === 'ssc_deo_keystroke_speed_v1') {
    correctKeystrokesPerHour = Number((counts.correctStrokes / minutes * 60).toFixed(2));
    const sscErrors = sscMistakeCounts(analysis, counts);
    scoredFullMistakes = sscErrors.fullErrors;
    scoredHalfMistakes = sscErrors.halfErrors;
    errorCount = sscErrors.totalErrors;
    errorPercentageValue = sscErrors.errorPercentage;
    const limit = profile.scoringStrategy === 'ssc_deo_keystroke_speed_v1' ? null : categoryLimit(profile, category);
    maximumErrorPercentage = limit;
    errorGateMet = profile.scoringStrategy === 'ssc_deo_keystroke_speed_v1' ? true : limit !== null && errorPercentageValue <= limit;
    speedGateMet = correctKeystrokesPerHour >= profile.minimumKeystrokesPerHour;
    accuracy = Number(Math.max(0, 100 - errorPercentageValue).toFixed(2));
    netWPM = Number((correctKeystrokesPerHour / 300).toFixed(2));
    qualified = speedGateMet && errorGateMet;
    requiredSpeed = profile.minimumKeystrokesPerHour;
  } else if (profile.scoringStrategy === 'rrb_ntpc_cbtst_v1') {
    const scoredFullErrors = counts.fullErrors;
    scoredFullMistakes = scoredFullErrors;
    errorCount = scoredFullErrors + counts.halfErrors / 2;
    errorPercentageValue = errorPercentage(scoredFullErrors, counts.halfErrors, counts.typedWords || counts.referenceWords);
    errorAllowancePercentage = Number(profile.errorRelaxationPercentage) || 0;
    rawErrors = scoredFullErrors + counts.halfErrors / 2;
    ignoredErrors = (counts.typedWords || 0) * errorAllowancePercentage / 100;
    const finalErrors = Math.max(0, rawErrors - ignoredErrors);
    excessErrors = finalErrors;
    penaltyWords = finalErrors * 10;
    netWPM = Number((Math.max(0, counts.typedWords - penaltyWords) / minutes).toFixed(2));
    accuracy = grossWPM > 0 ? Number((netWPM / grossWPM * 100).toFixed(2)) : 0;
    speedGateMet = netWPM >= profile.minimumNetWpm;
    minimumWordsMet = counts.typedWords >= profile.minimumAttemptedWords && (profile.requireFullPassageCompletion !== true || passageCompleted);
    qualified = minimumWordsMet && speedGateMet;
    errorCount = finalErrors;
    requiredSpeed = profile.minimumNetWpm;
  } else if (['capf_ldce_typing_v1', 'capf_hcm_direct_typing_v1'].includes(profile.scoringStrategy)) {
    grossWPM = Number((typedKeystrokes / (5 * minutes)).toFixed(2));
    rawErrors = counts.affectedWords;
    scoredFullMistakes = rawErrors;
    scoredHalfMistakes = 0;
    errorCount = rawErrors;
    errorAllowancePercentage = Number(profile.errorAllowancePercentage) || 0;
    const grossWords = typedKeystrokes / 5;
    const allowedErrors = counts.typedWords * errorAllowancePercentage / 100;
    ignoredErrors = Math.min(rawErrors, allowedErrors);
    excessErrors = Math.max(0, rawErrors - allowedErrors);
    penaltyWords = excessErrors * profile.excessErrorPenaltyWords;
    minimumKeystrokes = Number.isFinite(Number(profile.minimumKeystrokesPerHour))
      ? Number(profile.minimumKeystrokesPerHour) * minutes / 60
      : profile.minimumWpm * 5 * minutes;
    keystrokeGateMet = typedKeystrokes >= minimumKeystrokes;
    netWPM = Number((Math.max(0, grossWords - penaltyWords) / minutes).toFixed(2));
    errorPercentageValue = Number((rawErrors / Math.max(1, counts.typedWords) * 100).toFixed(2));
    accuracy = Number(Math.max(0, 100 - errorPercentageValue).toFixed(2));
    speedGateMet = netWPM >= profile.minimumWpm;
    qualified = speedGateMet && keystrokeGateMet;
    errorCount = rawErrors;
    requiredSpeed = profile.minimumWpm;
  }

  return {
    grossWPM, netWPM, accuracy, errorCount,
    fullMistakes: scoredFullMistakes, halfMistakes: scoredHalfMistakes,
    totalMistakes: scoredFullMistakes + scoredHalfMistakes / 2,
    weightedErrors: scoredFullMistakes + scoredHalfMistakes / 2,
    errorPercentage: errorPercentageValue,
    maximumErrorPercentage: profile.errorLimitsByCategory ? categoryLimit(profile, category) : profile.maximumErrorPercentage ?? null,
    maximumErrorCount: profile.maximumErrorCount ?? null,
    minimumNetWPM: profile.minimumNetWpm ?? null,
    minimumWPM: profile.minimumWpm ?? null,
    minimumKeystrokesPerHour: profile.minimumKeystrokesPerHour ?? null,
    minimumKeystrokes,
    keystrokeGateMet,
    errorAllowancePercentage,
    ignoredErrors,
    excessErrors,
    penaltyWords,
    rawErrors,
    correctKeystrokesPerHour, correctStrokes: counts.correctStrokes, typedKeystrokes,
    correctWords: Number(analysis.wordStats?.exactWords) || 0,
    typedWords: counts.typedWords, unattemptedWords: counts.unattemptedWords,
    referenceWords: counts.referenceWords, minimumWordsMet, fullPassageCompleted: passageCompleted,
    speedGateMet, errorGateMet, qualified,
    categoryUsed: category || null,
    categoryRequired: Boolean(profile.errorLimitsByCategory) && ['ssc_typing_error_percentage_v1', 'ssc_deo_keystroke_error_percentage_v1'].includes(profile.scoringStrategy) && !category,
    categoryStatus: Boolean(profile.errorLimitsByCategory) && ['ssc_typing_error_percentage_v1', 'ssc_deo_keystroke_error_percentage_v1'].includes(profile.scoringStrategy) ? (category ? 'applied' : 'not-set') : 'not-applicable',
    practiceOnly: profile.practiceOnly === true,
    scoringStrategy: profile.scoringStrategy, elapsed: duration,
    requirements: {
      ...(profile.minimumWpm == null ? {} : { wpm: { required: profile.minimumWpm, achieved: netWPM, met: speedGateMet } }),
      ...(profile.minimumNetWpm == null ? {} : { netWPM: { required: profile.minimumNetWpm, achieved: netWPM, met: speedGateMet } }),
      ...(profile.minimumKeystrokesPerHour == null ? {} : { correctKeystrokesPerHour: { required: profile.minimumKeystrokesPerHour, achieved: correctKeystrokesPerHour, met: speedGateMet } }),
      ...(minimumKeystrokes == null ? {} : { keystrokes: { required: minimumKeystrokes, achieved: typedKeystrokes, met: keystrokeGateMet } }),
      ...(profile.minimumAttemptedWords == null ? {} : { attemptedWords: { required: profile.minimumAttemptedWords, achieved: counts.typedWords, met: minimumWordsMet } }),
      ...(profile.maximumErrorPercentage == null && !profile.errorLimitsByCategory ? {} : { errorPercentage: { required: profile.errorLimitsByCategory ? categoryLimit(profile, category) : profile.maximumErrorPercentage, achieved: errorPercentageValue, met: errorGateMet } }),
      ...(errorAllowancePercentage == null ? {} : { errorAllowance: {
        required: errorAllowancePercentage,
        achieved: errorPercentageValue,
        met: null,
        ignoredErrors,
        excessErrors,
        penaltyWords,
        rawErrors
      } })
    }
  };
}
