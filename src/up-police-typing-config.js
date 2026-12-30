/**
 * UP Police typing profiles from the supplied exam-rules reference.
 * Official recruitment rules and simulator presentation defaults are kept separate.
 */
const UP_COMPUTER_OPERATOR_SOURCE = 'https://uppbpb.gov.in/FilesUploaded/Notice/202512151748559905acba682-54fe-468a-8b97-b950808eb6b6.pdf';
const UP_SI_ASI_2026_SOURCE = 'https://uppbpb.gov.in/FilesUploaded/Notice/vig_17122026468041f3-100b-42af-b723-4af0beba2241.pdf';
const profile = value => Object.freeze({
  durationSeconds: value.durationSeconds ?? 900,
  durationStatus: value.durationStatus || 'Provisional 15-minute simulator timer; the current UPPRPB notice does not specify the typing duration.',
  minimumWpm: value.minimumWpm ?? value.minimumNetWpm,
  accuracyThreshold: value.accuracyThreshold ?? 85,
  accuracyStatus: value.accuracyStatus || 'The 2026 UPPRPB notice specifies 85% accuracy; the detailed scoring procedure is pending.',
  inputMode: 'screen-to-screen',
  inputModeStatus: 'Screen-to-screen is the TypingSkillZone simulator interface; the current UPPRPB notice does not prescribe the display mode.',
  wordHighlightingEnabled: false,
  errorHighlightingEnabled: false,
  autoScrollEnabled: false,
  backspaceRule: 'unspecified',
  backspaceAllowed: false,
  backspaceStatus: 'Not specified by the controlling UPPRPB notice; disabled as a simulator default.',
  deleteAllowed: false,
  arrowKeysAllowed: false,
  pasteDisabled: true,
  ctrlAllowed: false,
  editingControlsStatus: 'Backspace, Delete, arrow-key and retyping rules are not specified by the controlling notice; editing is restricted only as a simulator default. Copy/paste is disabled.',
  passageFormats: Object.freeze(['normal', 'continuous', 'paragraph', 'tabbed']),
  keyboardOptions: Object.freeze(value.language === 'English' ? ['English (US)'] : []),
  keyboardLockedAtStart: true,
  languageChoiceLocked: true,
  retypeAllowed: false,
  retypeStatus: 'Retyping is not specified by the controlling notice; disabled as a simulator default.',
  targetWords: null,
  targetWordsStatus: 'No passage word target is specified by the current UPPRPB notice.',
  practiceOnly: true,
  qualificationStatus: 'Practice only: the current notice confirms speed and accuracy but leaves detailed typing procedure to a separate board instruction.',
  scoringStatus: 'Provisional exact-word accuracy diagnostic only; not an official result until the detailed typing procedure is published.',
  ...value
});

export const UP_POLICE_TYPING_PROFILES = Object.freeze({
  UP_POLICE_COMPUTER_OPERATOR_EN: profile({
    code: 'UP_POLICE_COMPUTER_OPERATOR_EN',
    scoringStrategy: 'up_police_full_half_v1',
    group: 'UP Police',
    posts: ['Computer Operator Grade A'],
    language: 'English',
    minimumNetWpm: 30,
    targetWords: 500,
    keyboardOptions: ['English (US)'],
    defaultKeyboard: 'English (US)',
    keyboardPolicy: 'English (US) keyboard for English typing; Unicode Inscript is reserved for the Hindi profile.',
    sourceStatus: 'UPPRPB Computer Operator Grade-A typing procedure published 15 December 2025: English 30 WPM/500 words and Hindi 25 WPM/400 words, 15 minutes each, 85% accuracy, full/half mistake categories, and Hindi Unicode Inscript. Backspace/retype controls are not specified.',
    sourceUrl: UP_COMPUTER_OPERATOR_SOURCE,
    durationStatus: 'Official procedure: 15 minutes for each language test.',
    accuracyStatus: 'Official procedure: 85% accuracy.',
    targetWordsStatus: 'Official approximate passage size: 500 English words / 400 Hindi words; it is not a hard disqualification gate.',
    practiceOnly: false,
    qualificationStatus: 'Official qualifying test; full and half mistake categories are applied.',
    scoringStatus: 'Official UPPRPB full/half mistake classification and 85% accuracy gate.',
    interTestIntervalMinutes: 10,
    interTestIntervalStatus: 'User-supplied rule: keep a 10-minute interval between the English and Hindi tests.'
  }),
  UP_POLICE_COMPUTER_OPERATOR_HI: profile({
    code: 'UP_POLICE_COMPUTER_OPERATOR_HI',
    scoringStrategy: 'up_police_full_half_v1',
    group: 'UP Police',
    posts: ['Computer Operator Grade A'],
    language: 'Hindi',
    minimumNetWpm: 25,
    targetWords: 400,
    keyboardOptions: ['Unicode Inscript'],
    defaultKeyboard: 'Unicode Inscript',
    keyboardPolicy: 'Unicode Inscript keyboard; use Unicode Hindi text',
    sourceStatus: 'UPPRPB Computer Operator Grade-A typing procedure published 15 December 2025: English 30 WPM/500 words and Hindi 25 WPM/400 words, 15 minutes each, 85% accuracy, full/half mistake categories, and Hindi Unicode Inscript. Backspace/retype controls are not specified.',
    sourceUrl: UP_COMPUTER_OPERATOR_SOURCE,
    durationStatus: 'Official procedure: 15 minutes for each language test.',
    accuracyStatus: 'Official procedure: 85% accuracy.',
    targetWordsStatus: 'Official approximate passage size: 500 English words / 400 Hindi words; it is not a separate disqualification gate.',
    practiceOnly: false,
    qualificationStatus: 'Official qualifying test; full and half mistake categories are applied.',
    scoringStatus: 'Official UPPRPB full/half mistake classification and 85% accuracy gate.',
    interTestIntervalMinutes: 10,
    interTestIntervalStatus: 'User-supplied rule: keep a 10-minute interval between the English and Hindi tests.'
  }),
  UP_POLICE_SI_CONFIDENTIAL_EN: profile({
    code: 'UP_POLICE_SI_CONFIDENTIAL_EN',
    scoringStrategy: 'up_police_provisional_word_accuracy_v1',
    group: 'UP Police',
    posts: ['Sub Inspector (Confidential)'],
    language: 'English',
    minimumNetWpm: 30,
    targetWords: null,
    keyboardPolicy: 'English QWERTY; simulator default',
    separateAssessment: { type: 'Hindi shorthand', minimumWpm: 80, includedInTypingScore: false, sequence: 'after typing test' },
    finalSelectionBasis: 'Written examination marks determine final selection; typing and shorthand are qualifying.',
    sourceStatus: 'UPPRPB 2026 SI/ASI notice confirms the post-specific typing speed and 85% accuracy; detailed duration, passage length, error classification and editing controls are to be prescribed separately by the Board.',
    sourceUrl: UP_SI_ASI_2026_SOURCE,
    durationStatus: 'Provisional 15-minute simulator timer; the 2026 notice does not specify duration.',
    targetWordsStatus: 'Not specified in the current 2026 notice; no passage word-count gate is applied.',
    accuracyStatus: '85% accuracy is specified; the detailed error-counting method is pending.',
    practiceOnly: true,
    qualificationStatus: 'Practice only until UPPRPB publishes the detailed typing-test procedure.',
    scoringStatus: 'Provisional exact-word diagnostic only; full/half mistake weighting is not specified for this recruitment cycle.'
  }),
  UP_POLICE_SI_CONFIDENTIAL_HI: profile({
    code: 'UP_POLICE_SI_CONFIDENTIAL_HI',
    scoringStrategy: 'up_police_provisional_word_accuracy_v1',
    group: 'UP Police',
    posts: ['Sub Inspector (Confidential)'],
    language: 'Hindi',
    minimumNetWpm: 25,
    targetWords: null,
    keyboardOptions: ['Unicode Inscript'],
    defaultKeyboard: 'Unicode Inscript',
    keyboardPolicy: 'Unicode Inscript keyboard; use Unicode Hindi text',
    separateAssessment: { type: 'Hindi shorthand', minimumWpm: 80, includedInTypingScore: false, sequence: 'after typing test' },
    finalSelectionBasis: 'Written examination marks determine final selection; typing and shorthand are qualifying.',
    sourceStatus: 'UPPRPB 2026 SI/ASI notice confirms the post-specific typing speed and 85% accuracy; detailed duration, passage length, error classification and editing controls are to be prescribed separately by the Board.',
    sourceUrl: UP_SI_ASI_2026_SOURCE,
    durationStatus: 'Provisional 15-minute simulator timer; the 2026 notice does not specify duration.',
    targetWordsStatus: 'Not specified in the current 2026 notice; no passage word-count gate is applied.',
    accuracyStatus: '85% accuracy is specified; the detailed error-counting method is pending.',
    practiceOnly: true,
    qualificationStatus: 'Practice only until UPPRPB publishes the detailed typing-test procedure.',
    scoringStatus: 'Provisional exact-word diagnostic only; full/half mistake weighting is not specified for this recruitment cycle.'
  }),
  UP_POLICE_ASI_CLERK_EN: profile({
    code: 'UP_POLICE_ASI_CLERK_EN',
    scoringStrategy: 'up_police_provisional_word_accuracy_v1',
    group: 'UP Police',
    posts: ['Assistant Sub Inspector (Clerk)'],
    language: 'English',
    minimumNetWpm: 30,
    targetWords: null,
    keyboardPolicy: 'English QWERTY; simulator default',
    sourceStatus: 'UPPRPB 2026 SI/ASI notice confirms the post-specific typing speed and 85% accuracy; detailed duration, passage length, error classification and editing controls are to be prescribed separately by the Board.',
    sourceUrl: UP_SI_ASI_2026_SOURCE,
    durationStatus: 'Provisional 15-minute simulator timer; the 2026 notice does not specify duration.',
    targetWordsStatus: 'Not specified in the current 2026 notice; no passage word-count gate is applied.',
    accuracyStatus: '85% accuracy is specified; the detailed error-counting method is pending.',
    practiceOnly: true,
    qualificationStatus: 'Practice only until UPPRPB publishes the detailed typing-test procedure.',
    scoringStatus: 'Provisional exact-word diagnostic only; full/half mistake weighting is not specified for this recruitment cycle.'
  }),
  UP_POLICE_ASI_CLERK_HI: profile({
    code: 'UP_POLICE_ASI_CLERK_HI',
    scoringStrategy: 'up_police_provisional_word_accuracy_v1',
    group: 'UP Police',
    posts: ['Assistant Sub Inspector (Clerk)'],
    language: 'Hindi',
    minimumNetWpm: 25,
    targetWords: null,
    keyboardOptions: ['Unicode Inscript'],
    defaultKeyboard: 'Unicode Inscript',
    keyboardPolicy: 'Unicode Inscript keyboard; use Unicode Hindi text',
    sourceStatus: 'UPPRPB 2026 SI/ASI notice confirms the post-specific typing speed and 85% accuracy; detailed duration, passage length, error classification and editing controls are to be prescribed separately by the Board.',
    sourceUrl: UP_SI_ASI_2026_SOURCE,
    durationStatus: 'Provisional 15-minute simulator timer; the 2026 notice does not specify duration.',
    targetWordsStatus: 'Not specified in the current 2026 notice; no passage word-count gate is applied.',
    accuracyStatus: '85% accuracy is specified; the detailed error-counting method is pending.',
    practiceOnly: true,
    qualificationStatus: 'Practice only until UPPRPB publishes the detailed typing-test procedure.',
    scoringStatus: 'Provisional exact-word diagnostic only; full/half mistake weighting is not specified for this recruitment cycle.'
  }),
  UP_POLICE_ASI_ACCOUNTANT_HI: profile({
    code: 'UP_POLICE_ASI_ACCOUNTANT_HI',
    scoringStrategy: 'up_police_provisional_word_accuracy_v1',
    group: 'UP Police',
    posts: ['Assistant Sub Inspector (Accounts)'],
    language: 'Hindi',
    minimumNetWpm: 15,
    targetWords: null,
    keyboardOptions: ['Unicode Inscript'],
    defaultKeyboard: 'Unicode Inscript',
    keyboardPolicy: 'Unicode Inscript keyboard; use Unicode Hindi text',
    sourceStatus: 'UPPRPB 2026 SI/ASI notice confirms the post-specific typing speed and 85% accuracy; detailed duration, passage length, error classification and editing controls are to be prescribed separately by the Board.',
    sourceUrl: UP_SI_ASI_2026_SOURCE,
    durationStatus: 'Provisional 15-minute simulator timer; the 2026 notice does not specify duration.',
    targetWordsStatus: 'Not specified in the current 2026 notice; no passage word-count gate is applied.',
    accuracyStatus: '85% accuracy is specified; the detailed error-counting method is pending.',
    practiceOnly: true,
    qualificationStatus: 'Practice only until UPPRPB publishes the detailed typing-test procedure.',
    scoringStatus: 'Provisional exact-word diagnostic only; full/half mistake weighting is not specified for this recruitment cycle.'
  })
});

function readConfig(value) {
  if (value && typeof value === 'object' && !Array.isArray(value)) return value;
  if (typeof value === 'string') {
    try {
      const parsed = JSON.parse(value);
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
    } catch { return {}; }
  }
  return {};
}

export function getUpPoliceTypingProfile(examOrCode) {
  const exam = examOrCode && typeof examOrCode === 'object' ? examOrCode : null;
  const code = String(exam ? (exam.code ?? exam.exam_code ?? '') : (examOrCode ?? '')).trim().toUpperCase();
  const base = UP_POLICE_TYPING_PROFILES[code];
  if (!base) return null;
  const stored = readConfig(exam?.profile_configuration ?? exam?.exam_profile_configuration);
  const override = exam?.up_police_typing_config && typeof exam.up_police_typing_config === 'object'
    ? exam.up_police_typing_config
    : readConfig(stored.up_police_typing_config);
  const rawMinimumWpm = Number(override.minimumWpm ?? override.minimumNetWpm ?? base.minimumWpm ?? base.minimumNetWpm);
  const minimumWpmValid = Number.isFinite(rawMinimumWpm) && rawMinimumWpm >= 0;
  const minimumWpm = minimumWpmValid ? rawMinimumWpm : Number(base.minimumWpm ?? base.minimumNetWpm) || 0;
  const rawDurationSeconds = Number(override.durationSeconds ?? base.durationSeconds);
  const durationValid = Number.isFinite(rawDurationSeconds) && rawDurationSeconds > 0;
  const durationSeconds = durationValid ? rawDurationSeconds : Number(base.durationSeconds);
  const rawAccuracyThreshold = Number(override.accuracyThreshold ?? base.accuracyThreshold);
  const accuracyValid = Number.isFinite(rawAccuracyThreshold) && rawAccuracyThreshold >= 0 && rawAccuracyThreshold <= 100;
  const accuracyThreshold = accuracyValid ? rawAccuracyThreshold : Number(base.accuracyThreshold);
  const requestedKeyboardOptions = override.keyboardOptions;
  const requestedDefaultKeyboard = override.defaultKeyboard;
  const keyboardOptionsValid = requestedKeyboardOptions === undefined ||
    (Array.isArray(requestedKeyboardOptions) &&
      JSON.stringify(requestedKeyboardOptions) === JSON.stringify(base.keyboardOptions));
  const defaultKeyboardValid = requestedDefaultKeyboard === undefined ||
    requestedDefaultKeyboard === base.defaultKeyboard;
  const keyboardOptions = [...base.keyboardOptions];
  const editingControlKeys = ['backspaceAllowed', 'deleteAllowed', 'arrowKeysAllowed', 'pasteDisabled', 'ctrlAllowed', 'retypeAllowed'];
  const editingControlOverrideActive = editingControlKeys.some(key =>
    typeof override[key] === 'boolean' && override[key] !== base[key]
  );
  const adminOverrideActive = !durationValid || !accuracyValid || !minimumWpmValid ||
    !keyboardOptionsValid || !defaultKeyboardValid ||
    durationSeconds !== Number(base.durationSeconds) ||
    minimumWpm !== Number(base.minimumWpm ?? base.minimumNetWpm) ||
    accuracyThreshold !== Number(base.accuracyThreshold) || editingControlOverrideActive;
  return {
    ...base,
    ...override,
    durationSeconds,
    minimumWpm,
    minimumNetWpm: minimumWpm,
    accuracyThreshold,
    scoringStrategy: base.scoringStrategy,
    practiceOnly: base.practiceOnly === true || adminOverrideActive,
    targetWords: base.targetWords ?? null,
    qualificationStatus: adminOverrideActive
      ? 'Practice only: an administrator override differs from the verified UPPRPB rule set.'
      : base.qualificationStatus,
    sourceStatus: base.sourceStatus,
    sourceUrl: base.sourceUrl,
    durationStatus: !durationValid
      ? 'Invalid administrator duration override rejected; using the profile default.'
      : durationSeconds !== Number(base.durationSeconds)
        ? 'Admin override: ' + (durationSeconds % 60 === 0 ? (durationSeconds / 60) + '-minute' : durationSeconds + '-second') + ' simulator timer; this differs from the verified UPPRPB duration.'
        : base.durationStatus,
    targetWordsStatus: base.targetWordsStatus,
    accuracyStatus: !accuracyValid
      ? 'Invalid administrator accuracy override rejected; using the profile default.'
      : accuracyThreshold !== Number(base.accuracyThreshold)
        ? 'Admin override: ' + accuracyThreshold + '% accuracy threshold; this differs from the verified UPPRPB rule.'
        : base.accuracyStatus,
    scoringStatus: base.scoringStatus,
    interTestIntervalMinutes: base.interTestIntervalMinutes,
    interTestIntervalStatus: base.interTestIntervalStatus,
    code: base.code,
    group: base.group,
    posts: base.posts,
    language: base.language,
    keyboardOptions,
    defaultKeyboard: base.defaultKeyboard,
    keyboardPolicy: base.keyboardPolicy,
    keyboardLockedAtStart: true,
    languageChoiceLocked: true
  };
}

export function validateUpPoliceTypingPassage(examOrCode, content, format) {
  const selected = getUpPoliceTypingProfile(examOrCode);
  if (!selected) return null;
  if (!selected.passageFormats.includes(String(format ?? '').toLowerCase())) {
    return 'This UP Police profile does not support the selected passage format.';
  }
  const text = String(content ?? '');
  if (selected.language === 'Hindi' && /[A-Za-z]/u.test(text) && !/[\u0900-\u097F]/u.test(text)) {
    return 'UP Police Hindi typing passages must contain Unicode Hindi text.';
  }
  return null;
}

export function evaluateUpPoliceTyping({ analysis, durationSeconds, profile }) {
  if (!analysis || !profile) return null;
  const minutes = Math.max(1 / 60, Number(durationSeconds) / 60 || Number(profile.durationSeconds) / 60 || 1);
  const referenceWords = Math.max(0, Number(analysis.wordStats?.referenceWords) || 0);
  const typedWords = Math.max(0, Number(analysis.wordStats?.typedWords) || 0);
  const exactWords = Math.max(0, Number(analysis.wordStats?.exactWords) || 0);
  const minimumWPM = Number(profile.minimumWpm ?? profile.minimumNetWpm) || 0;
  const rawMinimumAccuracy = profile.accuracyThreshold == null ? 85 : Number(profile.accuracyThreshold);
  const minimumAccuracy = Number.isFinite(rawMinimumAccuracy) ? Math.min(100, Math.max(0, rawMinimumAccuracy)) : 85;
  const scoringStrategy = profile.scoringStrategy || 'up_police_computer_operator_v1';
  let correctWords = Math.min(referenceWords, exactWords);
  let fullMistakes = Math.max(0, referenceWords - correctWords);
  let halfMistakes = 0;
  let partialWordFullErrors = 0;

  if (scoringStrategy === 'up_police_full_half_v1') {
    partialWordFullErrors = Math.max(0, Number(analysis.wordStats?.spellingErrors) || 0);
    const combinedCasePunctuationErrors = Array.isArray(analysis.rows)
      ? analysis.rows.filter(row => row.errorType === 'case-and-punctuation').length
      : 0;
    const unattemptedWords = Math.max(0, Number(analysis.wordStats?.unattemptedWords) || 0);
    fullMistakes = Math.max(0, Number(analysis.summary?.fullMistakes) || 0) + partialWordFullErrors + unattemptedWords;
    halfMistakes = Math.max(0, (Number(analysis.summary?.halfMistakes) || 0) - partialWordFullErrors) + combinedCasePunctuationErrors;
    const totalMistakes = fullMistakes + halfMistakes / 2;
    correctWords = Math.max(0, referenceWords - totalMistakes);
  }

  const totalMistakes = fullMistakes + halfMistakes / 2;
  const grossWPM = Number((typedWords / minutes).toFixed(2));
  const netWPM = Number((correctWords / minutes).toFixed(2));
  const accuracy = referenceWords ? Number((correctWords / referenceWords * 100).toFixed(2)) : 0;
  const speedGateMet = netWPM >= minimumWPM;
  const accuracyGateMet = accuracy >= minimumAccuracy;
  const qualified = speedGateMet && accuracyGateMet && profile.practiceOnly !== true && !profile.separateAssessment;
  const extraWords = Math.max(0, Number(analysis.wordStats?.extraWords) || 0);
  const omittedWords = Math.max(0, Number(analysis.wordStats?.omissions) || 0) +
    Math.max(0, Number(analysis.wordStats?.unattemptedWords) || 0);

  return {
    elapsed: Math.max(0, Number(durationSeconds) || Number(profile.durationSeconds) || 0),
    grossWPM,
    netWPM,
    accuracy,
    errorCount: Number(totalMistakes.toFixed(2)),
    fullMistakes,
    halfMistakes,
    totalMistakes: Number(totalMistakes.toFixed(2)),
    partialWordFullErrors,
    combinedCasePunctuationErrors: scoringStrategy === 'up_police_full_half_v1' ? (Array.isArray(analysis.rows) ? analysis.rows.filter(row => row.errorType === 'case-and-punctuation').length : 0) : 0,
    extraWords,
    omittedWords,
    correctWords: Number(correctWords.toFixed(2)),
    typedWords,
    minimumWPM,
    minimumAccuracy,
    speedGateMet,
    accuracyGateMet,
    qualified,
    scoringStrategy,
    evaluationMode: scoringStrategy === 'up_police_full_half_v1'
      ? 'UP Police full/half mistake net-speed and accuracy evaluation'
      : 'UP Police exact-word accuracy evaluation',
    requirements: {
      speed: { required: minimumWPM, achieved: netWPM, met: speedGateMet },
      accuracy: { required: minimumAccuracy, achieved: accuracy, met: accuracyGateMet }
    },
    practiceOnly: profile.practiceOnly === true || Boolean(profile.separateAssessment),
    qualificationStatus: profile.qualificationStatus || null,
    durationStatus: profile.durationStatus || null,
    targetWords: profile.targetWords ?? null,
    targetWordsStatus: profile.targetWordsStatus || null,
    accuracyStatus: profile.accuracyStatus || null,
    scoringStatus: profile.scoringStatus || null,
    interTestIntervalMinutes: profile.interTestIntervalMinutes ?? null
  };
}
