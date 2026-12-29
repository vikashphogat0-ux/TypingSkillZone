import { getNativeExamProfile } from './native-exam-profiles.js';
import { getDelhiPoliceAwotpoProfile } from './delhi-police-awotpo-config.js';
import { getDelhiPoliceHcmProfile } from './delhi-police-hcm-config.js';
import { getUpPoliceTypingProfile } from './up-police-typing-config.js';
import { getAiimsCreProfile } from './aiims-cre-config.js';
import { getAhcTypingProfile } from './ahc-typing-config.js';

function readProfileConfiguration(exam) {
  const value = exam?.profile_configuration ?? exam?.exam_profile_configuration;
  if (value && typeof value === 'object' && !Array.isArray(value)) return value;
  if (typeof value === 'string') {
    try { const parsed = JSON.parse(value); return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {}; }
    catch { return {}; }
  }
  return {};
}

export function getPracticeInputPolicy(exam = {}) {
  const code = String(exam.code || exam.exam_code || '').toUpperCase();
  const native = getNativeExamProfile(exam);
  const awotpo = getDelhiPoliceAwotpoProfile(exam);
  const upPolice = getUpPoliceTypingProfile(exam);
  if (upPolice) {
    return { examMode: upPolice.inputMode, allowedModes: [upPolice.inputMode], userMayChoose: false };
  }
  if (native) {
    const examMode = native.inputMode || 'screen-to-screen';
    const allowedModes = Array.isArray(native.inputModeOptions) && native.inputModeOptions.length
      ? [...native.inputModeOptions]
      : [examMode];
    return { examMode, allowedModes, userMayChoose: allowedModes.length > 1 };
  }
  if (code === 'DELHI_POLICE_HCM_EN' || code === 'DELHI_POLICE_HCM_HI') {
    return { examMode: 'paper-to-screen', allowedModes: ['paper-to-screen'], userMayChoose: false };
  }
  if (awotpo) {
    return { examMode: 'screen-to-screen', allowedModes: ['screen-to-screen'], userMayChoose: false };
  }
  const stored = readProfileConfiguration(exam);
  const ahc = exam.ahc_typing_config || exam.ahcTypingConfig || stored.ahc_typing_config || {};
  const aiims = exam.aiims_cre_config || exam.aiimsCreConfig || stored.aiims_cre_config || {};
  const configured = String(ahc.input_mode || ahc.inputMode || aiims.input_mode || aiims.inputMode || exam.input_mode || exam.inputMode || '').trim().toLowerCase();
  const examMode = configured === 'paper-to-screen' ? 'paper-to-screen' : 'screen-to-screen';
  return {
    examMode,
    // Every attempt uses only the interface configured for the examination.
    allowedModes: [examMode],
    userMayChoose: false
  };
}

export function resolvePracticeInputMode(exam, requestedMode) {
  const policy = getPracticeInputPolicy(exam);
  return policy.allowedModes.includes(requestedMode) ? requestedMode : policy.examMode;
}

export function getInputModeForDisplayMode(displayMode) {
  const mode = String(displayMode ?? '').trim().toLowerCase();
  if (mode === 'paper-to-screen') return 'paper-to-screen';
  if (['screen-to-screen', 'highlighted', 'unhighlighted'].includes(mode)) return 'screen-to-screen';
  return null;
}

export function resolvePracticeDisplayMode(exam, requestedMode) {
  const policy = getPracticeInputPolicy(exam);
  const stored = readProfileConfiguration(exam);
  const native = getNativeExamProfile(exam);
  const hcm = getDelhiPoliceHcmProfile(exam);
  const upPolice = getUpPoliceTypingProfile(exam);
  const aiims = getAiimsCreProfile(exam);
  const ahc = getAhcTypingProfile(exam);
  const nestedRules = [
    stored.native_exam_config,
    stored.aiims_cre_config,
    stored.ahc_typing_config,
    stored.delhi_police_hcm_config,
    stored.up_police_typing_config
  ].filter(value => value && typeof value === 'object' && !Array.isArray(value));
  const highlightingEnabled = [
    native?.wordHighlightingEnabled,
    hcm?.wordHighlightingEnabled,
    upPolice?.wordHighlightingEnabled,
    aiims?.wordHighlightingEnabled,
    ahc?.wordHighlightingEnabled,
    stored.wordHighlightingEnabled,
    stored.word_highlighting_enabled,
    ...nestedRules.flatMap(rule => [rule.wordHighlightingEnabled, rule.word_highlighting_enabled])
  ].some(value => value === true || value === 1 || value === '1');
  const configuredMode = requestedMode ?? stored.displayMode ?? stored.display_mode ??
    (highlightingEnabled ? 'highlighted' : policy.examMode);
  const mode = String(configuredMode ?? policy.examMode).trim().toLowerCase();
  const inputMode = getInputModeForDisplayMode(mode);
  if (!inputMode || !policy.allowedModes.includes(inputMode)) return policy.examMode;
  return mode === 'unhighlighted' ? 'screen-to-screen' : mode;
}

export function getEvaluationPresentation(exam = {}) {
  const code = String(exam.code || exam.exam_code || '').toUpperCase();
  const native = getNativeExamProfile(exam);
  const awotpo = getDelhiPoliceAwotpoProfile(exam);
  const upPolice = getUpPoliceTypingProfile(exam);
  const aiimsProfile = getAiimsCreProfile(exam);
  const ahcProfile = getAhcTypingProfile(exam);
  if (awotpo) {
    return [
      ['Profile', awotpo.name],
      ['Recruitment cycle', awotpo.recruitmentCycle],
      ['Duration', '15 minutes'],
      ['Passage', 'Length and presentation method are not specified in the central 2025 notice.'],
      ['Required entry', '1,000 key depressions in 15 minutes'],
      ['Entry format', 'MS Word is the required format; the browser editor simulates word processing and is not a full Microsoft Word application.'],
      ['Separate assessment', 'Basic computer functions are a separate qualifying test; they are not included in this typing profile.'],
      ['Scoring', 'The notice specifies the 1,000-key-depression threshold; it does not specify a word-count conversion or net-speed deduction formula.'],
      ['Error ceiling', 'No separate error ceiling or deduction formula is specified in the central notice.'],
      ['Qualification', 'Qualifying only; no typing marks'],
      ['Input mode', awotpo.inputModeStatus],
      ['Error policy', awotpo.errorPolicyStatus],
      ['Input restrictions', awotpo.inputRestrictionsStatus],
      ['Keyboard', awotpo.keyboardPolicy],
      ['Source', awotpo.sourceStatus + ' · ' + awotpo.sourceReference],
      ['Official notice', awotpo.sourceUrl]
    ];
  }
  if (ahcProfile) {
    const profile = ahcProfile;
    const rows = [
      ['Profile family', profile.group],
      ['Profile', profile.posts.join(' / ') + ' — ' + profile.language],
      ['Duration', (profile.durationSeconds / 60) + ' minutes'],
      ['Target passage', 'Fixed target: ' + profile.targetWords.toLocaleString('en-IN') + ' words.'],
      ['Minimum net speed', profile.minimumNetWpm + ' WPM'],
      ['Marks deduction', profile.maximumMarks + ' ÷ fixed target word count (' + profile.targetWords + ') per error'],
      ['Maximum marks', String(profile.maximumMarks)],
      ['Minimum marks', String(profile.minimumMarks)],
      ['Backspace', profile.backspaceAllowed ? 'Enabled (true)' : 'Disabled (false)'],
      ['Retyping', profile.retypeAllowed ? 'Allowed' : 'Not specified; disabled as a simulator default.'],
      ['Editing controls', profile.editingControlsStatus || 'Unspecified controls use simulator defaults.'],
      ['Qualification status', profile.shorthandComponent?.status === 'pending' ? 'Practice only; separate shorthand component pending.' : 'Typing component evaluation.'],
      ['Additional assessment', profile.shorthandComponent?.status === 'pending' ? 'Separate shorthand component (pending)' : 'No separate assessment configured.']
    ];
    return rows;
  }
  if (upPolice) {
    const rows = [
      ['Profile family', 'UP Police'],
      ['Profile', upPolice.posts.join(' / ') + ' — ' + upPolice.language],
      ['Duration', upPolice.durationStatus || ((upPolice.durationSeconds / 60) + ' minutes')],
      ['Target passage', upPolice.targetWordsStatus || (upPolice.targetWords == null ? 'No passage word target is specified.' : ('Approximately ' + upPolice.targetWords.toLocaleString('en-IN') + ' words; not a hard disqualification gate.'))],
      ['Minimum speed', upPolice.minimumWpm + ' WPM'],
      ['Accuracy gate', upPolice.accuracyStatus || (upPolice.accuracyThreshold + '% minimum')],
      ['Keyboard options', upPolice.keyboardOptions.join(' / ') || 'Not specified; simulator default'],
      ['Interface', 'No word highlighting, no error highlighting, no automatic scrolling'],
      ['Input mode', upPolice.inputModeStatus],
      ['Backspace', upPolice.backspaceStatus],
      ['Retyping', upPolice.retypeStatus || (upPolice.retypeAllowed ? 'Allowed' : 'Not specified; disabled by simulator default.')],
      ['Editing controls', upPolice.editingControlsStatus],
      ['Scoring', upPolice.scoringStatus || 'See the configured scoring strategy.'],
      ['Qualification', upPolice.qualificationStatus || (upPolice.practiceOnly ? 'Practice only' : 'Qualifying')],
      ['Additional assessment', upPolice.separateAssessment ? 'Separate ' + upPolice.separateAssessment.type + ' at ' + upPolice.separateAssessment.minimumWpm + ' WPM; ' + (upPolice.separateAssessment.sequence || 'separate from typing') + '; not included in typing score.' : 'No additional typing component in this profile.']
    ];
    if (upPolice.interTestIntervalMinutes) rows.push(['Inter-test interval', upPolice.interTestIntervalMinutes + ' minutes · ' + (upPolice.interTestIntervalStatus || 'configured interval')]);
    if (upPolice.finalSelectionBasis) rows.push(['Final selection', upPolice.finalSelectionBasis]);
    rows.push(['Source status', upPolice.sourceStatus]);
    if (upPolice.sourceUrl) rows.push(['Official notice', upPolice.sourceUrl]);
    return rows;
  }
  if (native) {
    const rows = [
      ['Profile family', native.family],
      ['Profile', native.name],
      ['Recruitment cycle', native.recruitmentCycle],
      ['Duration', native.durationSeconds ? (native.durationSeconds / 60) + ' minutes' : 'Not verified; official timed mode unavailable'],
      ['Input mode', native.inputModeStatus || (native.inputMode === 'paper-to-screen' ? 'Printed matter supplied; notice permits on-screen display too' : 'Simulator default; official notice does not prescribe display mode')],
      ['Error display', native.errorHighlightingEnabled ? 'Enabled' : 'Hidden during timed test']
    ];
    if (native.practiceOnly) rows.push(['Qualification', 'Practice only; ' + (native.qualificationStatus || 'official qualification is not assessed.')]);
    if (['ssc_typing_error_percentage_v1', 'ssc_chsl_2026_typing_v1'].includes(native.scoringStrategy)) {
      rows.push(
        ['Minimum speed', native.minimumWpm + ' WPM / ' + native.minimumKeystrokesPerHour.toLocaleString('en-IN') + ' correct KDPH'],
        ['Error allowance', native.errorLimitsByCategory
          ? 'UR ' + native.errorLimitsByCategory.UR + '%; reserved categories ' + Math.max(native.errorLimitsByCategory.UR, ...Object.values(native.errorLimitsByCategory).filter(value => value !== native.errorLimitsByCategory.UR)) + '% (supplied rules reference)'
          : 'No separate category error cutoff published in the 2026 notice; percentage is diagnostic only'],
        ['Mistake calculation', 'Full mistakes + half mistakes ÷ 2; CHSL denominator = total words in the master passage'],
        ['Full mistakes', 'Omission, substitution, addition, spelling, repetition and incomplete word (SSC 2022 guidelines)'],
        ['Half mistakes', 'Spacing, capitalization (English), punctuation, transposition and paragraph errors (SSC 2022 guidelines)'],
        ['Hindi keyboard', native.language === 'Hindi'
          ? (native.defaultKeyboard === 'Mangal' ? 'Mangal font only (official CHSLE 2026 rule)' : 'Simulator options; CHSLE 2025 notice did not prescribe one layout')
          : 'Not applicable'],
      );
    } else if (native.scoringStrategy === 'ssc_cgl_dest_practice_only_v1') {
      rows.push(
        ['Duration', '15 minutes'],
        ['Passage size', (native.targetPassageKeystrokes?.min ?? native.minimumKeystrokes ?? 0).toLocaleString('en-IN') + ' examination-text key depressions (practice target)'],
        ...(native.minimumKeystrokesPerHour ? [['Throughput target', native.minimumKeystrokesPerHour.toLocaleString('en-IN') + ' KDPH']] : []),
        ['Mistake calculation', 'Full mistakes + half mistakes ÷ 2; denominator = total words typed by the candidate'],
        ['Error reference', native.errorLimitsByCategory?.UR ? 'UR ' + native.errorLimitsByCategory.UR + '% reference only; specific DEST posts may require a stricter current-cycle limit' : 'No category ceiling supplied'],
        ['Qualification', 'Practice-only diagnostic; verify the current CGL DEST post-specific cutoff before treating the reference as qualifying']
      );
    } else if (['ssc_deo_keystroke_error_percentage_v1', 'ssc_deo_keystroke_speed_v1'].includes(native.scoringStrategy)) {
      rows.push(
        ['Correct entry speed', native.minimumKeystrokesPerHour.toLocaleString('en-IN') + ' correct key depressions/hour'],
        ['Test passage', native.targetPassageKeystrokes ? native.targetPassageKeystrokes.min.toLocaleString('en-IN') + '–' + native.targetPassageKeystrokes.max.toLocaleString('en-IN') + ' key depressions' : 'Passage length per notice'],
        ['Mistake allowance', native.maximumErrorPercentage == null ? 'No separate category error ceiling specified; correct-entry speed is the gate' : 'UR ' + native.errorLimitsByCategory?.UR + '%; other listed categories ' + Math.max(native.errorLimitsByCategory?.UR ?? 0, ...Object.values(native.errorLimitsByCategory || {}).filter(value => value !== native.errorLimitsByCategory?.UR)) + '%'],
        ['Duration', '15 minutes'],
        ['Scoring basis', 'Correctly entered key depressions, not WPM'],
      );
    } else if (native.scoringStrategy === 'rrb_ntpc_cbtst_v1') {
      rows.push(
        ['Minimum speed', native.minimumNetWpm + ' net WPM'],
        ['Minimum passage', native.minimumAttemptedWords + ' words must be typed'],
        ['Error relaxation', 'Exactly 5% of total typed words is subtracted from full + half/2 mistakes'],
        ['Error categories', 'RRB special instructions do not enumerate full/half categories; displayed category classification is simulator practice guidance'],
        ['Penalty', 'Each remaining mistake deducts 10 words before net speed calculation'],
        ['Hindi font choices', native.language === 'Hindi' ? 'Krutidev or Mangal' : 'Not applicable'],
        ['Retyping', 'Complete the full passage once, then restart from the beginning while the same 10-minute timer continues'],
        ...(native.warmupSeconds ? [['Warm-up', (native.warmupSeconds / 60) + ' minutes of unscored typing practice']] : []),
        ...(native.breakSeconds ? [['Pre-test break', (native.breakSeconds / 60) + ' minutes']] : []),
        ...(native.inputRestrictionsStatus ? [['Editing controls', native.inputRestrictionsStatus]] : []),
        ...(native.warmupTextStatus ? [['Warm-up passage', native.warmupTextStatus]] : []),
        ...(native.currentCycleNote ? [['Newer recruitment cycle', native.currentCycleNote]] : [])
      );
    } else if (['capf_ldce_typing_v1', 'capf_hcm_direct_typing_v1'].includes(native.scoringStrategy)) {
      rows.push(
        ['Minimum speed', native.minimumWpm + ' WPM'],
        ['Error allowance', native.errorAllowancePercentage + '% of words derived from total key depressions (key depressions ÷ 5)'],
        ['Mistake classification', native.errorClassificationStatus || 'Whole-word error calculation; confirm the cycle-specific notice'],
        ['Penalty', '10 words deducted for each mistake beyond the allowance'],
        ['Passage target', 'Approximately ' + native.passageWordTarget + ' words; ' + (native.passageSizeStatus || 'not a hard disqualification gate.')],
        ['Hindi keyboard/font', native.language === 'Hindi' ? native.keyboardPolicy : 'English QWERTY'],
        ['Passage font', native.fontFamilyOptions?.map(font => ({ 'times-new-roman':'Times New Roman', arial:'Arial', mangal:'Mangal' }[font] || font)).join(' / ') + ' · default ' + ({ 'times-new-roman':'Times New Roman', arial:'Arial', mangal:'Mangal' }[native.defaultFontFamily] || native.defaultFontFamily)],
        ['Force preset', native.force + ' · ' + native.backspaceRule + ' Backspace · ' + native.inputMode],
        ['Backspace details', native.backspaceStatus || 'See force-specific preset.'],
        ['Retyping', native.retypeAllowed ? 'Allowed' : 'Not allowed in this profile'],
        ['Highlighting / scrolling', (native.wordHighlightingEnabled ? 'Word highlighting on' : 'No word highlighting') + '; ' + (native.autoScrollEnabled ? 'auto-scroll on' : 'no automatic scrolling')],
        ['Qualification', native.qualificationStatus || 'Qualifying only; no typing marks awarded'],
        ['Editing controls', native.editingControlsStatus || 'Unspecified controls use simulator defaults.']
      );
    }
    rows.push(
      ['Qualification', native.practiceOnly
        ? 'Practice only — official cycle-specific qualification or timing is not fully verified'
        : (native.qualificationStatus || 'Official qualifying rule configured').replace(/_/g, ' ')],
      ['Source verification', native.sourceStatus],
      ['Official notice', native.sourceUrl]
    );
    return rows;
  }
  if (code === 'DELHI_POLICE_HCM_EN' || code === 'DELHI_POLICE_HCM_HI') {
    const hindi = code.endsWith('_HI');
    const hcmProfile = getDelhiPoliceHcmProfile(exam);
    const minimum = hindi ? 25 : 30;
    const passageWords = hindi ? 350 : 400;
    const bands = hindi
      ? '25 WPM = 10; 26–30 = 12; 31–35 = 15; 36–40 = 18; 41–45 = 21; above 45 = 25'
      : '30 WPM = 10; 31–35 = 12; 36–40 = 15; 41–45 = 18; 46–50 = 21; above 50 = 25';
    return [
      ['Evaluation', 'Delhi Police HCM net-speed marks slabs'],
      ['Duration', '10 minutes (600 seconds)'],
      ['Input mode', 'Printed hard-copy passage · paper-to-screen'],
      ['Scoring unit', 'One wrong word = one WPM deduction; no half mistakes'],
      ['Gross speed', '(total keystrokes ÷ 5) ÷ 10 minutes'],
      ['Net speed', 'Gross WPM − total whole-word mistakes (1 mistake = 1 WPM)'],
      ['Minimum net speed', minimum + ' WPM; below threshold is disqualified'],
      ['Marks', 'Out of 25; minimum 10 marks to qualify'],
      ['English / Hindi marks slabs', bands],
      ['Passage requirement', passageWords + ' words and ' + (hindi ? '1,750' : '2,000') + ' keystrokes minimum'],
      ['Backspace and retyping', 'Backspace and retyping from the beginning after finishing early are enabled per the supplied simulator rules; Delete and arrow navigation are not specified and are disabled by default.'],
      ['Error display', 'Hidden during the timed test; detailed errors shown in the result'],
      ['Counted errors', 'Omissions, substitutions, extra words, punctuation, capitalization, spacing/gaps and paragraph errors; one affected whole word = one mistake'],
      ['Passage formatting', 'Continuous, paragraph and tabbed formats are supported'],
      ['Keyboard options', hindi ? 'Mangal Inscript, Remington GAIL or Kruti Dev 010 (selectable simulator options)' : 'English QWERTY; no specific physical layout prescribed'],
      ['Passage font', hcmProfile.fontFamilyOptions.map(font => ({ 'times-new-roman':'Times New Roman', arial:'Arial', 'ibm-plex-mono':'IBM Plex Mono', 'courier-new':'Courier New', mangal:'Mangal' }[font] || font)).join(' / ') + ' · default ' + ({ 'times-new-roman':'Times New Roman', arial:'Arial', 'ibm-plex-mono':'IBM Plex Mono', 'courier-new':'Courier New', mangal:'Mangal' }[hcmProfile.defaultFontFamily] || hcmProfile.defaultFontFamily) + (hcmProfile.fontFamilyLocked ? ' (locked)' : ' (selectable)')],
      ['Policy provenance', 'Official 2025 notice verifies duration, speed, passage minimums, marks slabs and one-word-per-mistake scoring; keyboard/editing controls remain simulator defaults']
    ];
  }
  const ahcBase = getAhcTypingProfile(exam);
  const ahcOverride = exam.ahc_typing_config || exam.ahcTypingConfig || {};
  const ahc = ahcBase
    ? { ...ahcBase, ...ahcOverride }
    : (Object.keys(ahcOverride).length ? ahcOverride : null);
  const aiims = exam.aiims_cre_config || exam.aiimsCreConfig || getAiimsCreProfile(exam);
  if (ahc || code.startsWith('AHC_')) {
    const c = ahc || {};
    const max = Number(c.maximum_marks ?? c.maximumMarks ?? 25);
    const min = Number(c.minimum_marks ?? c.minimumMarks ?? 10);
    const speed = Number(c.minimum_net_wpm ?? c.minimumNetWpm ?? 30);
    const targetWords = Number(c.target_words ?? c.targetWords ?? getAhcTypingProfile(exam)?.targetWords ?? 0);
    return [
      ['Evaluation', 'AHC word-level marks evaluation'],
      ['Scoring unit', 'Each wrong or omitted reference word counts once'],
      ['Marks deduction', max + ' ÷ fixed target word count (' + targetWords + ') for each wrong or omitted word'],
      ['Marks formula', 'Marks = max(0, ' + max + ' − (wrong + omitted words) × (' + max + ' ÷ ' + targetWords + '))'],
      ['Extra words', 'Inserted words count as full mistakes'],
      ['Net speed', 'Correct reference words ÷ elapsed minutes'],
      ['Passage target', targetWords ? targetWords + ' words minimum' : 'Use the configured passage word-count gate'],
      ['Maximum marks', String(max)],
      ['Minimum qualifying marks', String(min)],
      ['Minimum net speed', speed + ' WPM'],
      ['Qualification', 'Both minimum marks and minimum net speed must be met'],
      ['Duration', Number(c.durationSeconds || 600) / 60 + ' minutes'],
      ['Input mode', c.inputModeStatus || c.inputMode || 'Configured simulator mode'],
      ['Backspace', c.backspaceStatus || (c.backspaceAllowed ? 'Enabled in current profile configuration' : 'Disabled in current profile configuration')],
      ['Retyping', c.retypeStatus || (c.retypeAllowed ? 'Allowed' : 'Disabled in current profile configuration')],
      ['Editing controls', c.editingControlsStatus || 'Unspecified controls use simulator defaults'],
      ['Additional assessment', c.shorthandComponent ? 'Separate shorthand component (' + (c.shorthandComponent.status || 'configured') + '); not included in typing score.' : 'No separate shorthand component in this profile.'],
      ['Qualification status', c.qualificationStatus || (c.practiceOnly ? 'Practice only' : 'Typing component qualification')],
      ['Source status', c.sourceStatus || 'Profile-specific rules'],
      ['Error display during test', 'Hidden; detailed errors appear in the result']
    ];
  }
  if (aiimsProfile || aiims || code.startsWith('AIIMS_CRE_')) {
    const c = aiimsProfile || aiims || {};
    const penalty = Number(c.penalty_strokes_per_mistake ?? c.penaltyStrokesPerMistake ?? 50);
    const minimum = Number(c.minimum_keystrokes ?? c.minimumKeystrokes ?? 0);
    const speed = c.minimum_net_wpm ?? c.minimumNetWpm;
    return [
      ['Evaluation', 'AIIMS CRE full/half mistake evaluation'],
      ['Scoring unit', 'Full mistake = 1; half mistake = 0.5'],
      ['Mistake penalty', penalty + ' strokes per total mistake (10 standard words)'],
      ['Penalty calculation', 'Penalty strokes = (' + penalty + ' × full mistakes) + (' + (penalty / 2) + ' × half mistakes)'],
      ['Net speed formula', 'max(0, typed strokes − penalty strokes) ÷ (5 × test minutes)'],
      ['Minimum keystrokes', minimum.toLocaleString('en-IN')],
      ['Minimum net speed', speed == null ? (c.minimum_net_keystrokes_per_hour ?? c.minimumNetKeystrokesPerHour ? Number(c.minimum_net_keystrokes_per_hour ?? c.minimumNetKeystrokesPerHour).toLocaleString('en-IN') + ' net KDPH' : 'No WPM threshold for this post') : Number(speed) + ' WPM'],
      ['Qualification', 'Minimum keystroke gate' + (speed == null ? (c.minimum_net_keystrokes_per_hour ?? c.minimumNetKeystrokesPerHour ? ' and net KDPH gate' : '') : ' and minimum net-speed gate')],
      ['Duration', Number(c.durationSeconds || 900) / 60 + ' minutes'],
      ['Keyboard options', Array.isArray(c.keyboardOptions) ? c.keyboardOptions.join(' / ') : 'Not specified'],
      ['Branch-restricted keyboard', Array.isArray(c.branchRestrictedKeyboardOptions) && c.branchRestrictedKeyboardOptions.length ? c.branchRestrictedKeyboardOptions.join(' / ') : 'None configured'],
      ['Backspace', c.backspaceStatus || 'Not specified; current simulator configuration applies'],
      ['Retyping', c.retypeStatus || 'Not specified; disabled as a simulator default'],
      ['Editing controls', c.editingControlsStatus || 'Unspecified controls use simulator defaults'],
      ['Qualification status', c.qualificationStatus || 'Practice only pending exact cycle/post confirmation'],
      ['Error display during test', 'Hidden; detailed errors appear in the result']
    ];
  }
  const mode = String(exam.evaluation_mode || '').toLowerCase();
  return [
    ['Evaluation', mode === 'word' ? 'Whole-word evaluation' : mode === 'character' ? 'Character-level evaluation' : 'Not configured'],
    ['Penalty per error', exam.error_penalty == null ? 'Not configured' : String(exam.error_penalty)],
    ['Maximum errors', exam.max_errors == null ? 'No configured limit' : String(exam.max_errors)],
    ['Minimum accuracy', exam.passing_accuracy == null ? 'Not configured' : String(exam.passing_accuracy) + '%'],
    ['Show errors during test', exam.show_errors_live === true || exam.show_errors_live === 1 ? 'Allowed' : 'Not allowed']
  ];
}
