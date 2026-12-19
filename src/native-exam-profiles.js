/**
 * Dedicated, versioned TypingSkillZone profiles for the first ready batch.
 * Official requirements and simulator-only behaviour are kept separate.
 * Recruitment-cycle details must be revised through a new profile version.
 */
const freezeProfile = value => Object.freeze({
  inputMode: 'screen-to-screen',
  ...value,
  keyboardOptions: Object.freeze([...(value.keyboardOptions || [])]),
  passageFormats: Object.freeze([...(value.passageFormats || [])])
});

export const NATIVE_EXAM_PROFILES = Object.freeze({
  BHU_JUNIOR_CLERK_EN: freezeProfile({
    code: 'BHU_JUNIOR_CLERK_EN', authority: 'Banaras Hindu University',
    name: 'BHU Junior Clerk — English', language: 'English', recruitmentCycle: '2026 re-test',
    profileVersion: 1, durationSeconds: 900, mockDurationSeconds: 300, preTestFlow: [{ stage: 'Mock 1', durationSeconds: 300 }, { stage: 'Break', durationSeconds: 300 }, { stage: 'Mock 2', durationSeconds: 300 }, { stage: 'Actual test', durationSeconds: 900 }], passageWordTarget: 600, minimumPassageWords: 450,
    minimumAttemptedWords: 450, minimumNetWpm: 30, minimumAccuracy: 85,
    keyboardOptions: ['QWERTY'], defaultKeyboard: 'QWERTY',
    passageFormats: ['paragraph', 'continuous'], backspaceRule: 'full',
    deleteAllowed: false, arrowKeysAllowed: false, pasteDisabled: true,
    errorHighlightingEnabled: false, wordHighlightingEnabled: false, autoScrollEnabled: false,
    scoringStrategy: 'bhu_correct_words_net_wpm_v1', practiceOnly: false,
    sourceUrl: 'https://bhu.ac.in/Images/files/Revised_SSI_Junior%20Clerk%20Typing%20Re-Test_28th%20Sep%202026.pdf',
    sourceStatus: 'official_cycle_notice_verified'
  }),
  BHU_JUNIOR_CLERK_HI: freezeProfile({
    code: 'BHU_JUNIOR_CLERK_HI', authority: 'Banaras Hindu University',
    name: 'BHU Junior Clerk — Hindi', language: 'Hindi', recruitmentCycle: '2026 re-test',
    profileVersion: 1, durationSeconds: 900, mockDurationSeconds: 300, preTestFlow: [{ stage: 'Mock 1', durationSeconds: 300 }, { stage: 'Break', durationSeconds: 300 }, { stage: 'Mock 2', durationSeconds: 300 }, { stage: 'Actual test', durationSeconds: 900 }], passageWordTarget: 500, minimumPassageWords: 375,
    minimumAttemptedWords: 375, minimumNetWpm: 25, minimumAccuracy: 85,
    keyboardOptions: ['Mangal InScript', 'Remington GAIL'],
    defaultKeyboard: 'Mangal InScript', keyboardLockedAtStart: true,
    passageFormats: ['paragraph', 'continuous'], backspaceRule: 'full',
    deleteAllowed: false, arrowKeysAllowed: false, pasteDisabled: true,
    errorHighlightingEnabled: false, wordHighlightingEnabled: false, autoScrollEnabled: false,
    scoringStrategy: 'bhu_correct_words_net_wpm_v1', practiceOnly: false,
    sourceUrl: 'https://bhu.ac.in/Images/files/Revised_SSI_Junior%20Clerk%20Typing%20Re-Test_28th%20Sep%202026.pdf',
    sourceStatus: 'official_cycle_notice_verified'
  }),
  BIHAR_JEEVIKA_OFFICE_ASSISTANT_EN: freezeProfile({
    code: 'BIHAR_JEEVIKA_OFFICE_ASSISTANT_EN', authority: 'Bihar Rural Livelihoods Promotion Society',
    name: 'Bihar Jeevika Office Assistant — English', language: 'English', recruitmentCycle: '2025 advertisement',
    profileVersion: 1, durationSeconds: 300, mockDurationSeconds: 120, passageWordTarget: 200, minimumPassageWords: null,
    minimumAttemptedWords: 200, minimumNetWpm: null, minimumAccuracy: 98.5,
    keyboardOptions: ['QWERTY'], defaultKeyboard: 'QWERTY',
    passageFormats: ['paragraph', 'continuous'], backspaceRule: 'full', paragraphSeparatorKey: 'Tab', blockDoubleSpaces: true,
    deleteAllowed: false, arrowKeysAllowed: false, pasteDisabled: true,
    errorHighlightingEnabled: false, wordHighlightingEnabled: false, autoScrollEnabled: false,
    maximumMarks: 5, halfMistakeWeight: 0.5,
    scoringStrategy: 'brlps_word_match_half_mistake_v1', practiceOnly: false,
    sourceUrl: 'https://www.brlps.in/UplodFiles/Career/Detailed%20Advertisement%202025%20-%20Final%20ONLY%20BPIU%20Level.pdf',
    sourceStatus: 'official_advertisement_verified', scoringStatus: 'simulator_half_mistake_policy'
  }),
  BIHAR_JEEVIKA_OFFICE_ASSISTANT_HI: freezeProfile({
    code: 'BIHAR_JEEVIKA_OFFICE_ASSISTANT_HI', authority: 'Bihar Rural Livelihoods Promotion Society',
    name: 'Bihar Jeevika Office Assistant — Hindi', language: 'Hindi', recruitmentCycle: '2025 advertisement',
    profileVersion: 1, durationSeconds: 300, mockDurationSeconds: 120, passageWordTarget: 150, minimumPassageWords: null,
    minimumAttemptedWords: 150, minimumNetWpm: null, minimumAccuracy: 98.5,
    keyboardOptions: ['Mangal Unicode', 'Mangal InScript', 'Remington GAIL'],
    defaultKeyboard: 'Mangal Unicode', keyboardLockedAtStart: true,
    passageFormats: ['paragraph', 'continuous'], backspaceRule: 'full', paragraphSeparatorKey: 'Tab', blockDoubleSpaces: true,
    deleteAllowed: false, arrowKeysAllowed: false, pasteDisabled: true,
    errorHighlightingEnabled: false, wordHighlightingEnabled: false, autoScrollEnabled: false,
    maximumMarks: 5, halfMistakeWeight: 0.5,
    scoringStrategy: 'brlps_word_match_half_mistake_v1', practiceOnly: false,
    sourceUrl: 'https://www.brlps.in/UplodFiles/Career/Detailed%20Advertisement%202025%20-%20Final%20ONLY%20BPIU%20Level.pdf',
    sourceStatus: 'official_advertisement_verified', scoringStatus: 'simulator_half_mistake_policy'
  }),
  BPSSC_STENO_ASI_EN: freezeProfile({
    code: 'BPSSC_STENO_ASI_EN', authority: 'Bihar Police Subordinate Services Commission',
    name: 'BPSSC Steno ASI — English', language: 'English', recruitmentCycle: 'Advertisement 01/2024',
    profileVersion: 1, durationSeconds: 600, passageWordTarget: 300, minimumPassageWords: 300,
    minimumAttemptedWords: 300, minimumNetWpm: null, minimumWpm: 30, maximumErrorPercentage: 10,
    keyboardOptions: ['QWERTY'], defaultKeyboard: 'QWERTY',
    passageFormats: ['paragraph', 'continuous'], backspaceRule: 'full',
    deleteAllowed: false, arrowKeysAllowed: false, pasteDisabled: true,
    errorHighlightingEnabled: false, wordHighlightingEnabled: false, autoScrollEnabled: false,
    scoringStrategy: 'bpssc_asi_qualifying_word_error_v1', practiceOnly: false,
    sourceUrl: 'https://bpssc.bihar.gov.in/Advts/Advt.%20No.-01-2024-Steno%20ASI.pdf',
    sourceStatus: 'official_speed_and_error_ceilings_verified_error_weighting_unconfirmed', errorWeightingStatus: 'full_word_errors_only_provisional'
  }),
  BPSSC_STENO_ASI_HI: freezeProfile({
    code: 'BPSSC_STENO_ASI_HI', authority: 'Bihar Police Subordinate Services Commission',
    name: 'BPSSC Steno ASI — Hindi', language: 'Hindi', recruitmentCycle: 'Advertisement 01/2024',
    profileVersion: 1, durationSeconds: 600, passageWordTarget: 300, minimumPassageWords: 300,
    minimumAttemptedWords: 300, minimumNetWpm: null, minimumWpm: 30, maximumErrorPercentage: 5,
    keyboardOptions: ['Mangal InScript', 'Remington GAIL', 'Kruti Dev 010'],
    defaultKeyboard: 'Mangal InScript', keyboardLockedAtStart: true,
    passageFormats: ['paragraph', 'continuous'], backspaceRule: 'full',
    deleteAllowed: false, arrowKeysAllowed: false, pasteDisabled: true,
    errorHighlightingEnabled: false, wordHighlightingEnabled: false, autoScrollEnabled: false,
    scoringStrategy: 'bpssc_asi_qualifying_word_error_v1', practiceOnly: false,
    sourceUrl: 'https://bpssc.bihar.gov.in/Advts/Advt.%20No.-01-2024-Steno%20ASI.pdf',
    sourceStatus: 'official_speed_and_error_ceilings_verified_error_weighting_unconfirmed', errorWeightingStatus: 'full_word_errors_only_provisional'
  }),
  JKSSB_JUNIOR_ASSISTANT_EN: freezeProfile({
    code: 'JKSSB_JUNIOR_ASSISTANT_EN', authority: 'Jammu and Kashmir Services Selection Board',
    name: 'JKSSB Junior Assistant — English', language: 'English', recruitmentCycle: '2026 notice',
    profileVersion: 1, durationSeconds: 600, passageWordTarget: null, minimumPassageWords: null,
    minimumAttemptedWords: 1, minimumNetWpm: 35, minimumAccuracy: 90,
    keyboardOptions: ['QWERTY'], defaultKeyboard: 'QWERTY',
    passageFormats: ['paragraph', 'continuous'], backspaceRule: 'word',
    deleteAllowed: false, arrowKeysAllowed: false, pasteDisabled: true,
    errorHighlightingEnabled: false, wordHighlightingEnabled: false, autoScrollEnabled: false,
    scoringStrategy: 'jkssb_ja_net_speed_accuracy_v1', marksScaling: null,
    practiceOnly: false, sourceUrl: 'https://jkssb.nic.in/',
    sourceStatus: 'official_speed_accuracy_verified_interface_is_simulator_policy'
  }),
  MPSC_GROUP_C_CERT_EN: freezeProfile({
    code: 'MPSC_GROUP_C_CERT_EN', authority: 'Maharashtra Public Service Commission',
    name: 'MPSC Group C — English Certificate Practice', language: 'English',
    recruitmentCycle: 'Certificate preparation only', profileVersion: 1,
    durationSeconds: 600, passageWordTarget: null, minimumPassageWords: null,
    minimumAttemptedWords: 1, minimumNetWpm: 40, minimumAccuracy: null,
    keyboardOptions: ['QWERTY'], defaultKeyboard: 'QWERTY', keyboardPolicy: 'simulator_default_not_official', durationPolicy: 'practice_default_not_official',
    passageFormats: ['paragraph', 'continuous'], backspaceRule: 'full',
    deleteAllowed: true, arrowKeysAllowed: true, pasteDisabled: true,
    errorHighlightingEnabled: false, wordHighlightingEnabled: false, autoScrollEnabled: false,
    scoringStrategy: 'certificate_practice_only_v1', practiceOnly: true,
    sourceStatus: 'mpsc_typing_test_cancelled_certificate_practice_only'
  }),
  MPSC_GROUP_C_CERT_MR: freezeProfile({
    code: 'MPSC_GROUP_C_CERT_MR', authority: 'Maharashtra Public Service Commission',
    name: 'MPSC Group C — Marathi Certificate Practice', language: 'Marathi',
    recruitmentCycle: 'Certificate preparation only', profileVersion: 1,
    durationSeconds: 600, passageWordTarget: null, minimumPassageWords: null,
    minimumAttemptedWords: 1, minimumNetWpm: 30, minimumAccuracy: null,
    keyboardOptions: ['Marathi Unicode'], defaultKeyboard: 'Marathi Unicode', keyboardPolicy: 'simulator_default_not_official', durationPolicy: 'practice_default_not_official',
    passageFormats: ['paragraph', 'continuous'], backspaceRule: 'full',
    deleteAllowed: true, arrowKeysAllowed: true, pasteDisabled: true,
    errorHighlightingEnabled: false, wordHighlightingEnabled: false, autoScrollEnabled: false,
    scoringStrategy: 'certificate_practice_only_v1', practiceOnly: true,
    sourceStatus: 'mpsc_typing_test_cancelled_certificate_practice_only'
  })
});

export function getNativeExamProfile(examOrCode) {
  const exam = examOrCode && typeof examOrCode === 'object' ? examOrCode : null;
  const code = String(exam ? (exam.code ?? exam.exam_code ?? '') : (examOrCode ?? '')).trim().toUpperCase();
  return NATIVE_EXAM_PROFILES[code] || null;
}

function rowsOf(analysis) {
  return Array.isArray(analysis?.rows) ? analysis.rows : [];
}

function wordCounts(analysis) {
  const rows = rowsOf(analysis);
  const referenceWords = Math.max(0, Number(analysis?.wordStats?.referenceWords) || 0);
  const typedWords = Math.max(0, Number(analysis?.wordStats?.typedWords) || 0);
  const unattemptedWords = Math.max(0, Number(analysis?.wordStats?.unattemptedWords) || 0);
  const correctWords = rows.filter(row => row.status === 'correct' && !row.spacingError).length;
  const halfErrorTypes = new Set(['capitalization', 'punctuation', 'case-and-punctuation']);
  const isHalfMistake = row => Boolean(row.spacingError) || (row.status === 'partial' && halfErrorTypes.has(row.errorType));
  const fullErrors = rows.filter(row => ['wrong', 'missing', 'extra'].includes(row.status) || (row.status === 'partial' && !isHalfMistake(row))).length;
  const halfErrors = rows.filter(isHalfMistake).length;
  return { referenceWords, typedWords, unattemptedWords, correctWords, fullErrors, halfErrors };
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
    return profile.name + ' requires a passage of at least ' + profile.minimumPassageWords + ' words; this passage has ' + words + '.';
  }
  return null;
}

export function evaluateNativeExamTyping({ analysis, typedText, durationSeconds, profile }) {
  if (!profile || !analysis) throw new TypeError('Native examination scoring requires a profile and typing analysis.');
  const duration = Number(durationSeconds || profile.durationSeconds);
  if (!Number.isFinite(duration) || duration <= 0) throw new RangeError('Native examination duration must be positive.');
  const minutes = duration / 60;
  const { referenceWords, typedWords, unattemptedWords, correctWords, fullErrors, halfErrors } = wordCounts(analysis);
  const denominator = Math.max(1, referenceWords || typedWords);
  let grossWPM = Number((typedWords / minutes).toFixed(2));
  const fullMistakes = fullErrors + unattemptedPenalty;
  const halfMistakes = halfErrors;
  const unattemptedPenalty = profile.scoringStrategy === 'brlps_word_match_half_mistake_v1' ? unattemptedWords : 0;
  const weightedErrors = fullErrors + (profile.halfMistakeWeight ?? 0) * halfErrors + unattemptedPenalty;
  let netWPM = Number((Math.max(0, typedWords - weightedErrors) / minutes).toFixed(2));
  let accuracy = grossWPM > 0 ? Number((netWPM / grossWPM * 100).toFixed(1)) : 0;
  let errorPercentage = Number((weightedErrors / denominator * 100).toFixed(2));
  let marksObtained = null;
  let maximumMarks = profile.maximumMarks ?? null;
  let minimumMarks = profile.meritScoring?.minimumMarks ?? null;
  let qualified = false;
  let minimumWordsMet = typedWords >= (profile.minimumAttemptedWords || 1);
  let speedGateMet = profile.minimumWpm != null ? grossWPM >= profile.minimumWpm : profile.minimumNetWpm == null || netWPM >= profile.minimumNetWpm;
  let accuracyGateMet = profile.minimumAccuracy == null || accuracy >= profile.minimumAccuracy;
  let errorGateMet = profile.maximumErrorPercentage == null || errorPercentage <= profile.maximumErrorPercentage;

  if (profile.scoringStrategy === 'bhu_correct_words_net_wpm_v1') {
    netWPM = Number((correctWords / minutes).toFixed(2));
    accuracy = grossWPM > 0 ? Number((netWPM / grossWPM * 100).toFixed(1)) : 0;
    speedGateMet = netWPM >= profile.minimumNetWpm;
    accuracyGateMet = accuracy >= profile.minimumAccuracy;
    qualified = minimumWordsMet && speedGateMet && accuracyGateMet;
  } else if (profile.scoringStrategy === 'brlps_word_match_half_mistake_v1') {
    netWPM = Number((Math.max(0, typedWords - weightedErrors) / minutes).toFixed(2));
    accuracy = Number((Math.max(0, denominator - weightedErrors) / denominator * 100).toFixed(1));
    errorPercentage = Number((weightedErrors / denominator * 100).toFixed(2));
    marksObtained = Number((Math.max(0, (maximumMarks || 0) * (1 - weightedErrors / denominator))).toFixed(2));
    accuracyGateMet = accuracy >= profile.minimumAccuracy;
    qualified = minimumWordsMet && accuracyGateMet;
  } else if (profile.scoringStrategy === 'bpssc_asi_qualifying_word_error_v1') {
    const attemptedDenominator = Math.max(1, typedWords);
    errorPercentage = Number((fullErrors / attemptedDenominator * 100).toFixed(2));
    accuracy = Number((100 - errorPercentage).toFixed(1));
    netWPM = Number((Math.max(0, typedWords - fullErrors) / minutes).toFixed(2));
    speedGateMet = grossWPM >= profile.minimumWpm;
    errorGateMet = errorPercentage <= profile.maximumErrorPercentage;
    qualified = minimumWordsMet && speedGateMet && errorGateMet;
    if (profile.meritScoring?.formula === 'proportional_accuracy') {
      maximumMarks = Number(profile.meritScoring.maximumMarks) || 25;
      minimumMarks = Number(profile.meritScoring.minimumMarks) || 10;
      marksObtained = Number((maximumMarks * accuracy / 100).toFixed(2));
      qualified = qualified && marksObtained >= minimumMarks;
    }
  } else if (profile.scoringStrategy === 'jkssb_ja_net_speed_accuracy_v1') {
    const keystrokes = Array.from(String(typedText ?? '')).length;
    grossWPM = Number((keystrokes / 5 / minutes).toFixed(2));
    accuracy = typedWords > 0 ? Number((correctWords / typedWords * 100).toFixed(1)) : 0;
    netWPM = Number((grossWPM * accuracy / 100).toFixed(2));
    speedGateMet = netWPM >= profile.minimumNetWpm;
    accuracyGateMet = accuracy >= profile.minimumAccuracy;
    qualified = minimumWordsMet && speedGateMet && accuracyGateMet;
    if (profile.marksScaling?.type === 'proportional_net_wpm') {
      maximumMarks = Number(profile.marksScaling.maximumMarks) || 20;
      marksObtained = Number(Math.min(maximumMarks, netWPM / (Number(profile.marksScaling.referenceWpm) || 75) * maximumMarks).toFixed(2));
    }
  } else if (profile.practiceOnly) {
    netWPM = Number((correctWords / minutes).toFixed(2));
    accuracy = grossWPM > 0 ? Number((netWPM / grossWPM * 100).toFixed(1)) : 0;
    speedGateMet = netWPM >= profile.minimumNetWpm;
    qualified = null;
  }

  return {
    grossWPM,
    keystrokes: Array.from(String(typedText ?? '')).length,
    netWPM, accuracy, errorCount: weightedErrors,
    fullMistakes, halfMistakes, totalMistakes: fullErrors + unattemptedPenalty + halfErrors / 2,
    weightedErrors, errorPercentage, marksObtained, maximumMarks,
    minimumNetWPM: profile.minimumNetWpm, minimumWPM: profile.minimumWpm ?? null, minimumMarks,
    correctWords, typedWords, unattemptedWords, referenceWords, minimumWordsMet,
    speedGateMet, accuracyGateMet, errorGateMet,
    qualified, practiceOnly: profile.practiceOnly === true,
    scoringStrategy: profile.scoringStrategy, elapsed: duration,
    requirements: {
      attemptedWords: { required: profile.minimumAttemptedWords || 1, achieved: typedWords, met: minimumWordsMet },
      ...(profile.minimumWpm == null ? {} : { wpm: { required: profile.minimumWpm, achieved: grossWPM, met: speedGateMet } }),
      ...(profile.minimumWpm == null ? {} : { wpm: { required: profile.minimumWpm, achieved: grossWPM, met: speedGateMet } }),
      ...(profile.minimumNetWpm == null ? {} : { netWPM: { required: profile.minimumNetWpm, achieved: netWPM, met: speedGateMet } }),
      ...(profile.minimumAccuracy == null ? {} : { accuracy: { required: profile.minimumAccuracy, achieved: accuracy, met: accuracyGateMet } }),
      ...(profile.maximumErrorPercentage == null ? {} : { errorPercentage: { required: profile.maximumErrorPercentage, achieved: errorPercentage, met: errorGateMet } })
    }
  };
}
