/**
 * UP Police typing profiles from the supplied exam-rules reference.
 * Official recruitment rules and simulator presentation defaults are kept separate.
 */
const profile = value => Object.freeze({
  durationSeconds: 900,
  minimumWpm: value.minimumWpm ?? value.minimumNetWpm,
  accuracyThreshold: 85,
  inputMode: 'screen-to-screen',
  inputModeStatus: 'UPPRPB split-screen interface; passage and input remain visible together.',
  wordHighlightingEnabled: false,
  errorHighlightingEnabled: false,
  autoScrollEnabled: false,
  backspaceRule: 'full',
  backspaceAllowed: true,
  backspaceStatus: 'Backspace is allowed in the supplied UPPRPB typing rules.',
  deleteAllowed: false,
  arrowKeysAllowed: false,
  pasteDisabled: true,
  editingControlsStatus: 'Delete and arrow-key rules are not specified in the supplied UP Police instructions; disabled as simulator defaults. Copy/paste is disabled.',
  passageFormats: Object.freeze(['normal', 'continuous', 'paragraph', 'tabbed']),
  keyboardOptions: Object.freeze(value.language === 'English' ? ['English (US)'] : []),
  keyboardLockedAtStart: true,
  languageChoiceLocked: true,
  retypeAllowed: false,
  ...value
});

export const UP_POLICE_TYPING_PROFILES = Object.freeze({
  UP_POLICE_COMPUTER_OPERATOR_EN: profile({
    code: 'UP_POLICE_COMPUTER_OPERATOR_EN',
    scoringStrategy: 'up_police_computer_operator_v1',
    group: 'UP Police',
    posts: ['Computer Operator Grade A'],
    language: 'English',
    minimumNetWpm: 30,
    targetWords: 500,
    keyboardPolicy: 'English QWERTY; simulator default',
    sourceStatus: 'UPPRPB Computer Operator Grade-A 2025/2026 notice: 30/25 WPM, 15 minutes, 85% accuracy, Hindi Unicode Inscript; detailed full/half mistake weighting is not specified'
  }),
  UP_POLICE_COMPUTER_OPERATOR_HI: profile({
    code: 'UP_POLICE_COMPUTER_OPERATOR_HI',
    scoringStrategy: 'up_police_computer_operator_v1',
    group: 'UP Police',
    posts: ['Computer Operator Grade A'],
    language: 'Hindi',
    minimumNetWpm: 25,
    targetWords: 400,
    keyboardOptions: ['Unicode Inscript'],
    defaultKeyboard: 'Unicode Inscript',
    keyboardPolicy: 'Unicode Inscript keyboard; use Unicode Hindi text',
    sourceStatus: 'UPPRPB Computer Operator Grade-A 2025/2026 notice: 30/25 WPM, 15 minutes, 85% accuracy, Hindi Unicode Inscript; detailed full/half mistake weighting is not specified'
  }),
  UP_POLICE_SI_CONFIDENTIAL_EN: profile({
    code: 'UP_POLICE_SI_CONFIDENTIAL_EN',
    scoringStrategy: 'up_police_full_half_v1',
    group: 'UP Police',
    posts: ['Sub Inspector (Confidential)'],
    language: 'English',
    minimumNetWpm: 30,
    targetWords: 500,
    keyboardPolicy: 'English QWERTY; simulator default',
    separateAssessment: { type: 'Hindi shorthand', minimumWpm: 80, includedInTypingScore: false },
    sourceStatus: 'user_supplied_rules; UPPRPB 2026 SI/ASI notice reference'
  }),
  UP_POLICE_SI_CONFIDENTIAL_HI: profile({
    code: 'UP_POLICE_SI_CONFIDENTIAL_HI',
    scoringStrategy: 'up_police_full_half_v1',
    group: 'UP Police',
    posts: ['Sub Inspector (Confidential)'],
    language: 'Hindi',
    minimumNetWpm: 25,
    targetWords: 400,
    keyboardOptions: ['Unicode Inscript'],
    defaultKeyboard: 'Unicode Inscript',
    keyboardPolicy: 'Unicode Inscript keyboard; use Unicode Hindi text',
    separateAssessment: { type: 'Hindi shorthand', minimumWpm: 80, includedInTypingScore: false },
    sourceStatus: 'user_supplied_rules; UPPRPB 2026 SI/ASI notice reference'
  }),
  UP_POLICE_ASI_CLERK_EN: profile({
    code: 'UP_POLICE_ASI_CLERK_EN',
    scoringStrategy: 'up_police_full_half_v1',
    group: 'UP Police',
    posts: ['Assistant Sub Inspector (Clerk)'],
    language: 'English',
    minimumNetWpm: 30,
    targetWords: 500,
    keyboardPolicy: 'English QWERTY; simulator default',
    sourceStatus: 'user_supplied_rules; UPPRPB 2026 SI/ASI notice reference'
  }),
  UP_POLICE_ASI_CLERK_HI: profile({
    code: 'UP_POLICE_ASI_CLERK_HI',
    scoringStrategy: 'up_police_full_half_v1',
    group: 'UP Police',
    posts: ['Assistant Sub Inspector (Clerk)'],
    language: 'Hindi',
    minimumNetWpm: 25,
    targetWords: 400,
    keyboardOptions: ['Unicode Inscript'],
    defaultKeyboard: 'Unicode Inscript',
    keyboardPolicy: 'Unicode Inscript keyboard; use Unicode Hindi text',
    sourceStatus: 'user_supplied_rules; UPPRPB 2026 SI/ASI notice reference'
  }),
  UP_POLICE_ASI_ACCOUNTANT_HI: profile({
    code: 'UP_POLICE_ASI_ACCOUNTANT_HI',
    scoringStrategy: 'up_police_full_half_v1',
    group: 'UP Police',
    posts: ['Assistant Sub Inspector (Accounts)'],
    language: 'Hindi',
    minimumNetWpm: 15,
    targetWords: 250,
    keyboardOptions: ['Unicode Inscript'],
    defaultKeyboard: 'Unicode Inscript',
    keyboardPolicy: 'Unicode Inscript keyboard; use Unicode Hindi text',
    sourceStatus: 'user_supplied_rules; UPPRPB 2026 SI/ASI notice reference'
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
  const minimumWpm = Number(override.minimumWpm ?? override.minimumNetWpm ?? base.minimumWpm ?? base.minimumNetWpm) || 0;
  return { ...base, ...override, minimumWpm, minimumNetWpm: minimumWpm,
    code: base.code, group: base.group, posts: base.posts, language: base.language,
    sourceStatus: base.sourceStatus,
    keyboardOptions: Array.isArray(override.keyboardOptions ?? base.keyboardOptions)
      ? [...(override.keyboardOptions ?? base.keyboardOptions)] : [] };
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
  const minimumAccuracy = Number(profile.accuracyThreshold) || 85;
  const scoringStrategy = profile.scoringStrategy || 'up_police_computer_operator_v1';
  let correctWords = Math.min(referenceWords, exactWords);
  let fullMistakes = Math.max(0, referenceWords - correctWords);
  let halfMistakes = 0;
  let partialWordFullErrors = 0;

  if (scoringStrategy === 'up_police_full_half_v1') {
    const partialWords = Math.max(0, Number(analysis.wordStats?.partialWords) || 0);
    const caseErrors = Math.min(partialWords, Math.max(0, Number(analysis.wordStats?.caseErrors) || 0));
    partialWordFullErrors = Math.max(0, partialWords - caseErrors);
    const unattemptedWords = Math.max(0, Number(analysis.wordStats?.unattemptedWords) || 0);
    fullMistakes = Math.max(0, Number(analysis.summary?.fullMistakes) || 0) + partialWordFullErrors + unattemptedWords;
    halfMistakes = Math.max(0, (Number(analysis.summary?.halfMistakes) || 0) - partialWordFullErrors);
    const totalMistakes = fullMistakes + halfMistakes / 2;
    correctWords = Math.max(0, referenceWords - totalMistakes);
  }

  const totalMistakes = fullMistakes + halfMistakes / 2;
  const grossWPM = Number((typedWords / minutes).toFixed(2));
  const netWPM = Number((correctWords / minutes).toFixed(2));
  const accuracy = referenceWords ? Number((correctWords / referenceWords * 100).toFixed(2)) : 0;
  const speedGateMet = grossWPM >= minimumWPM;
  const accuracyGateMet = accuracy >= minimumAccuracy;
  const qualified = speedGateMet && accuracyGateMet;
  const extraWords = Math.max(0, Number(analysis.wordStats?.extraWords) || 0);
  const omittedWords = Math.max(0, Number(analysis.wordStats?.omissions) || 0) +
    Math.max(0, Number(analysis.wordStats?.unattemptedWords) || 0);

  return {
    grossWPM,
    netWPM,
    accuracy,
    errorCount: Number(totalMistakes.toFixed(2)),
    fullMistakes,
    halfMistakes,
    totalMistakes: Number(totalMistakes.toFixed(2)),
    partialWordFullErrors,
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
      ? 'UP Police full and half mistake accuracy evaluation'
      : 'UP Police exact-word accuracy evaluation',
    requirements: {
      speed: { required: minimumWPM, achieved: grossWPM, met: speedGateMet },
      accuracy: { required: minimumAccuracy, achieved: accuracy, met: accuracyGateMet }
    },
    practiceOnly: Boolean(profile.separateAssessment)
  };
}
