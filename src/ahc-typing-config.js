export const AHC_TYPING_PROFILES = Object.freeze({
  AHC_JA_PA_EN: Object.freeze({
    group: 'AHC Group C', posts: ['Junior Assistant', 'Paid Apprentice'], language: 'English',
    durationSeconds: 600, scoringStrategy: 'ahc_word_deduction_v1', practiceOnly: false, targetWords: 300, minimumNetWpm: 30, maximumMarks: 25, minimumMarks: 10,
    keyboardOptions: [], passageFormats: ['normal', 'continuous', 'paragraph', 'tabbed'],
    wordHighlightingEnabled: false, errorHighlightingEnabled: false, autoScrollEnabled: false,
    backspaceAllowed: true, deleteAllowed: false, arrowKeysAllowed: false, pasteDisabled: true, keyboardLockedAtStart: true, languageChoiceLocked: true, editingControlsStatus: 'Delete and arrow-key rules are not specified in the supplied AHC profile; disabled as simulator defaults.', inputMode: 'screen-to-screen', shorthandComponent: null
  }),
  AHC_JA_PA_HI_MANGAL: Object.freeze({
    group: 'AHC Group C', posts: ['Junior Assistant', 'Paid Apprentice'], language: 'Hindi',
    durationSeconds: 600, scoringStrategy: 'ahc_word_deduction_v1', practiceOnly: false, targetWords: 250, minimumNetWpm: 25, maximumMarks: 25, minimumMarks: 10,
    keyboardOptions: ['Mangal Inscript'], passageFormats: ['normal', 'continuous', 'paragraph', 'tabbed'],
    wordHighlightingEnabled: false, errorHighlightingEnabled: false, autoScrollEnabled: false,
    backspaceAllowed: true, deleteAllowed: false, arrowKeysAllowed: false, pasteDisabled: true, keyboardLockedAtStart: true, languageChoiceLocked: true, editingControlsStatus: 'Delete and arrow-key rules are not specified in the supplied AHC profile; disabled as simulator defaults.', inputMode: 'screen-to-screen', shorthandComponent: null
  }),
  AHC_STENO_EN: Object.freeze({
    group: 'AHC Stenographer Grade III', posts: ['Stenographer Grade III'], language: 'English',
    durationSeconds: 600, scoringStrategy: 'ahc_word_deduction_v1', practiceOnly: true, targetWords: 300, minimumNetWpm: 30, maximumMarks: 25, minimumMarks: 10,
    keyboardOptions: [], passageFormats: ['normal', 'continuous', 'paragraph', 'tabbed'],
    wordHighlightingEnabled: false, errorHighlightingEnabled: false, autoScrollEnabled: false,
    backspaceAllowed: true, deleteAllowed: false, arrowKeysAllowed: false, pasteDisabled: true, keyboardLockedAtStart: true, languageChoiceLocked: true, editingControlsStatus: 'Delete and arrow-key rules are not specified in the supplied AHC profile; disabled as simulator defaults.', inputMode: 'screen-to-screen',
    shorthandComponent: { status: 'pending', maximumMarks: 50 }
  }),
  AHC_STENO_HI_MANGAL: Object.freeze({
    group: 'AHC Stenographer Grade III', posts: ['Stenographer Grade III'], language: 'Hindi',
    durationSeconds: 600, scoringStrategy: 'ahc_word_deduction_v1', practiceOnly: true, targetWords: 250, minimumNetWpm: 25, maximumMarks: 25, minimumMarks: 10,
    keyboardOptions: ['Mangal Inscript'], passageFormats: ['normal', 'continuous', 'paragraph', 'tabbed'],
    wordHighlightingEnabled: false, errorHighlightingEnabled: false, autoScrollEnabled: false,
    backspaceAllowed: true, deleteAllowed: false, arrowKeysAllowed: false, pasteDisabled: true, keyboardLockedAtStart: true, languageChoiceLocked: true, editingControlsStatus: 'Delete and arrow-key rules are not specified in the supplied AHC profile; disabled as simulator defaults.', inputMode: 'screen-to-screen',
    shorthandComponent: { status: 'pending', maximumMarks: 50 }
  }),
  AHC_RO_ARO_EN: Object.freeze({
    group: 'AHC High Court Cadre', posts: ['Review Officer', 'Assistant Review Officer'], language: 'English',
    durationSeconds: 1200, scoringStrategy: 'ahc_word_deduction_v1', practiceOnly: false, targetWords: 500, minimumNetWpm: 25, maximumMarks: 50, minimumMarks: 25,
    allowEarlySubmission: true,
    keyboardOptions: [], passageFormats: ['normal', 'continuous', 'paragraph', 'tabbed'],
    wordHighlightingEnabled: false, errorHighlightingEnabled: false, autoScrollEnabled: false,
    backspaceAllowed: true, deleteAllowed: false, arrowKeysAllowed: false, pasteDisabled: true, keyboardLockedAtStart: true, languageChoiceLocked: true, editingControlsStatus: 'Delete and arrow-key rules are not specified in the supplied AHC profile; disabled as simulator defaults.', inputMode: 'screen-to-screen', shorthandComponent: null
  }),
  AHC_COMPUTER_ASSISTANT_EN: Object.freeze({
    group: 'AHC High Court Cadre', posts: ['Computer Assistant'], language: 'English',
    durationSeconds: 1200, scoringStrategy: 'ahc_word_deduction_v1', practiceOnly: false, targetWords: 500, minimumNetWpm: 25, maximumMarks: 50, minimumMarks: 25,
    allowEarlySubmission: true,
    keyboardOptions: [], passageFormats: ['normal', 'continuous', 'paragraph', 'tabbed'],
    wordHighlightingEnabled: false, errorHighlightingEnabled: false, autoScrollEnabled: false,
    backspaceAllowed: true, deleteAllowed: false, arrowKeysAllowed: false, pasteDisabled: true, keyboardLockedAtStart: true, languageChoiceLocked: true, editingControlsStatus: 'Delete and arrow-key rules are not specified in the supplied AHC profile; disabled as simulator defaults.', inputMode: 'screen-to-screen', shorthandComponent: null
  })
});

function readObject(value) {
  if (value && typeof value === 'object' && !Array.isArray(value)) return value;
  if (typeof value === 'string') {
    try { const parsed = JSON.parse(value); return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {}; }
    catch { return {}; }
  }
  return {};
}

export function getAhcTypingProfile(examOrCode) {
  const exam = examOrCode && typeof examOrCode === 'object' ? examOrCode : null;
  const code = String(exam ? (exam.code ?? exam.exam_code ?? '') : (examOrCode ?? '')).trim().toUpperCase();
  const base = AHC_TYPING_PROFILES[code];
  if (!base) return null;
  const stored = readObject(exam?.profile_configuration ?? exam?.exam_profile_configuration);
  const direct = exam?.ahc_typing_config;
  const override = direct && typeof direct === 'object' ? direct : readObject(stored.ahc_typing_config);
  const profile = { ...base, ...override, group: base.group, posts: base.posts, language: base.language };
  const positiveNumber = (value, fallback, { integer = false, min = 0, max = Number.MAX_SAFE_INTEGER } = {}) => {
    const parsed = Number(value);
    if (!Number.isFinite(parsed) || parsed < min || parsed > max || (integer && !Number.isInteger(parsed))) return fallback;
    return parsed;
  };
  profile.durationSeconds = positiveNumber(profile.durationSeconds, base.durationSeconds, { integer: true, min: 60, max: 7200 });
  profile.targetWords = positiveNumber(profile.targetWords, base.targetWords, { integer: true, min: 1, max: 10000 });
  profile.minimumNetWpm = positiveNumber(profile.minimumNetWpm, base.minimumNetWpm, { min: 1, max: 200 });
  profile.maximumMarks = positiveNumber(profile.maximumMarks, base.maximumMarks, { min: 0.01, max: 1000 });
  profile.minimumMarks = positiveNumber(profile.minimumMarks, base.minimumMarks, { min: 0, max: profile.maximumMarks });
  if (profile.minimumMarks > profile.maximumMarks) {
    profile.maximumMarks = base.maximumMarks;
    profile.minimumMarks = base.minimumMarks;
  }
  profile.keyboardOptions = Array.isArray(profile.keyboardOptions) ? profile.keyboardOptions.map(String) : [];
  profile.practiceOnly = base.practiceOnly;
  profile.scoringStrategy = base.scoringStrategy;
  profile.shorthandComponent = base.shorthandComponent;
  profile.passageFormats = Array.isArray(profile.passageFormats) ? profile.passageFormats.map(String) : [];
  profile.minimumKeystrokes = profile.targetWords * 5;
  profile.backspaceAllowed = base.backspaceAllowed; profile.deleteAllowed = base.deleteAllowed; profile.arrowKeysAllowed = base.arrowKeysAllowed; profile.pasteDisabled = base.pasteDisabled; profile.keyboardLockedAtStart = base.keyboardLockedAtStart; profile.languageChoiceLocked = base.languageChoiceLocked;
  // The supplied AHC console rules disable these controls in timed attempts.
  profile.enterAllowed = false;
  profile.tabAllowed = false;
  profile.escapeAllowed = false;
  profile.ctrlAllowed = false;
  return profile;
}

export function countPassageWords(value) {
  const text = String(value ?? '').trim();
  return text ? text.split(/\s+/u).length : 0;
}

export function validateAhcTypingPassage(examOrCode, content, format, formatterConfig) {
  const profile = getAhcTypingProfile(examOrCode);
  if (!profile) return null;
  const words = countPassageWords(content);
  if (words < profile.targetWords) {
    return 'TypingSkillZone AHC practice requires at least ' + profile.targetWords.toLocaleString('en-IN') + ' words for this profile; this passage has ' + words.toLocaleString('en-IN') + '.';
  }
  if (!profile.passageFormats.includes(String(format ?? '').toLowerCase())) {
    return 'This AHC practice profile does not support the selected passage format.';
  }
  if (profile.language === 'Hindi') {
    const formatter = readObject(formatterConfig);
    const fontFamily = String(formatter.fontFamily ?? formatter.font_family ?? '').toLowerCase();
    if (fontFamily !== 'mangal') return 'TypingSkillZone AHC Hindi passages must use the Mangal Unicode font with the Mangal Inscript keyboard layout.';
  }
  return null;
}

export function evaluateAhcTyping({ analysis, durationSeconds, profile }) {
  if (!profile || !analysis) throw new TypeError('AHC scoring requires a profile and typing analysis.');
  const duration = Number(durationSeconds ?? profile?.durationSeconds);
  if (!Number.isFinite(duration) || duration <= 0) throw new RangeError('AHC timed practice requires a positive duration.');
  const rows = Array.isArray(analysis.rows) ? analysis.rows : [];
  const omittedWords = rows.filter(row => row.status === 'missing').length + Math.max(0, Number(analysis.wordStats?.unattemptedWords) || 0);
  const wrongWords = rows.reduce((total, row) => {
    if (row.status !== 'wrong' && row.status !== 'partial' &&
        !(row.status === 'correct' && Boolean(row.spacingError))) return total;
    const start = Number(row.expectedIndex);
    const end = Number(row.expectedIndexEnd ?? start);
    const affectedReferenceWords = Number.isInteger(start) && start >= 0 &&
      Number.isInteger(end) && end >= start ? end - start + 1 : 1;
    return total + affectedReferenceWords;
  }, 0);
  const extraWords = rows.filter(row => row.status === 'extra').length;
  const lastMappedTypedIndex = rows.reduce((last, row) => {
    const expectedIndex = Number(row.expectedIndex);
    const typedIndex = Number(row.typedIndex);
    if (!Number.isInteger(expectedIndex) || expectedIndex < 0 ||
        !Number.isInteger(typedIndex) || typedIndex < 0) return last;
    const typedIndexEnd = Number(row.typedIndexEnd ?? typedIndex);
    return Math.max(last, Number.isInteger(typedIndexEnd) ? typedIndexEnd : typedIndex);
  }, -1);
  const ignoredExtraWords = Number(analysis.wordStats?.unattemptedWords) === 0
    ? rows.filter(row => row.status === 'extra' && row.typedIndex > lastMappedTypedIndex).length
    : 0;
  const scoredExtraWords = Math.max(0, extraWords - ignoredExtraWords);
  // Only words beyond the completed passage are ignored; inserted words
  // inside the passage are full mistakes under the AHC marking scheme.
  const errorCount = wrongWords + omittedWords + scoredExtraWords;
  const referenceWords = Math.max(1, Number(analysis.wordStats?.referenceWords) || profile.targetWords);
  const typedWords = Number(analysis.wordStats?.typedWords) || 0;
  const correctWords = rows.filter(row => row.status === 'correct' && !row.spacingError).length;
  const minutes = duration / 60;
  const grossWPM = Number((typedWords / minutes).toFixed(2));
  const netWPM = Number((correctWords / minutes).toFixed(2));
  const marksDenominator = Math.max(1, Number(profile.targetWords) || referenceWords);
  const deduction = errorCount * (profile.maximumMarks / marksDenominator);
  const marksObtained = Math.max(0, Math.min(profile.maximumMarks, profile.maximumMarks - deduction));
  const marksDisplay = Number(marksObtained.toFixed(2));
  const accuracy = Number((marksObtained / profile.maximumMarks * 100).toFixed(1));
  const speedGateMet = netWPM >= profile.minimumNetWpm;
  const marksGateMet = marksObtained >= profile.minimumMarks;
  return {
    grossWPM, netWPM, accuracy, errorCount, penaltyWords: errorCount, fullMistakes: errorCount, halfMistakes: 0, totalMistakes: errorCount, wrongWords, omittedWords, extraWords, ignoredExtraWords, scoredExtraWords,
    correctWords, typedWords, marksObtained: marksDisplay,
    scoringStrategy: 'ahc_word_deduction_v1',
    marksObtainedExact: marksObtained, maximumMarks: profile.maximumMarks,
    minimumMarks: profile.minimumMarks, minimumNetWPM: profile.minimumNetWpm,
    marksPerWordNumerator: profile.maximumMarks,
    marksPerWordDenominator: marksDenominator,
    deductionPerError: Number((profile.maximumMarks / marksDenominator).toFixed(4)),
    totalDeduction: Number(deduction.toFixed(2)),
    elapsed: duration, qualified: speedGateMet && marksGateMet, typingComponentQualified: speedGateMet && marksGateMet,
    practiceOnly: profile.shorthandComponent?.status === 'pending',
    qualificationStatus: profile.shorthandComponent?.status === 'pending'
      ? 'Typing component only; the separate shorthand component is pending.'
      : 'AHC typing component evaluation.',
    speedGateMet, marksGateMet,
    requirements: {
      netWPM: { required: profile.minimumNetWpm, achieved: netWPM, met: speedGateMet },
      marks: { required: profile.minimumMarks, achieved: marksDisplay, met: marksGateMet }
    }
  };
}
