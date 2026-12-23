/**
 * UP Police typing profiles from the supplied exam-rules reference.
 * Official recruitment rules and simulator presentation defaults are kept separate.
 */
const profile = value => Object.freeze({
  durationSeconds: 900,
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
  minimumPassageWords: value.language === 'Hindi' ? 375 : 450,
  keyboardOptions: Object.freeze(value.language === 'English' ? ['English (US)'] : []),
  keyboardLockedAtStart: true,
  languageChoiceLocked: true,
  retypeAllowed: false,
  ...value
});

export const UP_POLICE_TYPING_PROFILES = Object.freeze({
  UP_POLICE_COMPUTER_OPERATOR_EN: profile({
    code: 'UP_POLICE_COMPUTER_OPERATOR_EN',
    group: 'UP Police',
    posts: ['Computer Operator Grade A'],
    language: 'English',
    minimumNetWpm: 30,
    targetWords: 500,
    keyboardPolicy: 'English QWERTY; simulator default',
    sourceStatus: 'user_supplied_rules; Computer Operator Grade A official typing instructions referenced to UPPRPB 2022'
  }),
  UP_POLICE_COMPUTER_OPERATOR_HI: profile({
    code: 'UP_POLICE_COMPUTER_OPERATOR_HI',
    group: 'UP Police',
    posts: ['Computer Operator Grade A'],
    language: 'Hindi',
    minimumNetWpm: 25,
    targetWords: 400,
    keyboardOptions: ['Unicode Inscript'],
    defaultKeyboard: 'Unicode Inscript',
    keyboardPolicy: 'Unicode Inscript keyboard; use Unicode Hindi text',
    sourceStatus: 'user_supplied_rules; Computer Operator Grade A official typing instructions referenced to UPPRPB 2022'
  }),
  UP_POLICE_SI_CONFIDENTIAL_EN: profile({
    code: 'UP_POLICE_SI_CONFIDENTIAL_EN',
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
    group: 'UP Police',
    posts: ['Assistant Sub Inspector (Accounts)'],
    language: 'Hindi',
    minimumNetWpm: 15,
    targetWords: 400,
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
  return { ...base, ...override, code, keyboardOptions: Array.isArray(override.keyboardOptions ?? base.keyboardOptions)
    ? [...(override.keyboardOptions ?? base.keyboardOptions)] : [] };
}

export function validateUpPoliceTypingPassage(examOrCode, content, format) {
  const selected = getUpPoliceTypingProfile(examOrCode);
  if (!selected) return null;
  if (!selected.passageFormats.includes(String(format ?? '').toLowerCase())) {
    return 'This UP Police profile does not support the selected passage format.';
  }
  const text = String(content ?? '');
  const wordCount = text.trim() ? text.trim().split(/\\s+/u).length : 0;
  if (wordCount < Number(selected.minimumPassageWords || 0)) {
    return 'UP Police passage must contain at least ' + selected.minimumPassageWords + ' words for this profile.';
  }
  if (selected.language === 'Hindi' && /[A-Za-z]/u.test(text) && !/[\u0900-\u097F]/u.test(text)) {
    return 'UP Police Hindi typing passages must contain Unicode Hindi text.';
  }
  return null;
}

export function evaluateUpPoliceTyping({ analysis, durationSeconds = 900, profile }) {
  if (!profile || !analysis) throw new TypeError('UP Police scoring requires a profile and typing analysis.');
  const duration = Number(durationSeconds);
  if (duration !== profile.durationSeconds) throw new RangeError('UP Police typing duration does not match the selected profile.');
  const stats = analysis.wordStats || {};
  const summary = analysis.summary || {};
  const referenceWords = Math.max(0, Number(stats.referenceWords) || 0);
  const correctWords = Math.max(0, Number(stats.exactWords) || 0);
  const typedWords = Math.max(0, Number(stats.typedWords) || 0);
  const fullMistakes = Math.max(0, Number(summary.fullMistakes) || 0);
  const halfMistakes = Math.max(0, Number(summary.halfMistakes) || 0);
  const totalMistakes = fullMistakes + halfMistakes / 2;
  const accuracy = referenceWords > 0 ? Number((correctWords / referenceWords * 100).toFixed(2)) : 0;
  const netWPM = Number((correctWords / (duration / 60)).toFixed(2));
  const speedGateMet = netWPM >= profile.minimumNetWpm;
  const accuracyGateMet = accuracy >= profile.accuracyThreshold;
  const qualified = speedGateMet && accuracyGateMet;
  return {
    grossWPM: Number((typedWords / (duration / 60)).toFixed(2)),
    netWPM,
    accuracy,
    errorCount: totalMistakes,
    fullMistakes,
    halfMistakes,
    totalMistakes,
    typedWords,
    referenceWords,
    correctWords,
    minimumNetWPM: profile.minimumNetWpm,
    minimumAccuracy: profile.accuracyThreshold,
    elapsed: duration,
    qualified,
    speedGateMet,
    accuracyGateMet,
    practiceOnly: false,
    scoringStrategy: 'up_police_word_accuracy_v1',
    requirements: {
      netWPM: { required: profile.minimumNetWpm, achieved: netWPM, met: speedGateMet },
      accuracy: { required: profile.accuracyThreshold, achieved: accuracy, met: accuracyGateMet }
    }
  };
}
