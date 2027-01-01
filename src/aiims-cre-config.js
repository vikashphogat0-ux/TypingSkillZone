export const AIIMS_CRE_PROFILES = Object.freeze({
  'AIIMS_CRE_LDC_UDC_JAA_SAA_EN': Object.freeze({
    group: 'AIIMS CRE', posts: ['LDC', 'UDC', 'JAA', 'SAA'], language: 'English',
    durationSeconds: 900, scoringStrategy: 'aiims_cre_typing_v1', minimumKeystrokes: 2625, minimumNetWpm: 35,
    penaltyStrokesPerMistake: 50, keyboardOptions: [], passageFormats: ['paragraph', 'tabbed'],
    wordHighlightingEnabled: false, errorHighlightingEnabled: false, autoScrollEnabled: false, backspaceAllowed: true, backspaceStatus: 'The supplied AIIMS CRE rules do not specify Backspace; enabled as the current simulator configuration, not an asserted official rule.', retypeAllowed: false, retypeStatus: 'Retyping is not specified in the supplied AIIMS CRE rules; disabled as a simulator default.', deleteAllowed: false, arrowKeysAllowed: false, pasteDisabled: true, keyboardLockedAtStart: true, inputMode: 'screen-to-screen', practiceOnly: true, qualificationStatus: 'User-supplied AIIMS CRE simulator rules; exact post/cycle match requires review against the controlling notice.', editingControlsStatus: 'Delete and arrow-key rules are not specified; disabled as simulator defaults. Backspace remains enabled only as the current simulator configuration, not as a verified official rule.'
  }),
  'AIIMS_CRE_LDC_UDC_JAA_SAA_HI': Object.freeze({
    group: 'AIIMS CRE', posts: ['LDC', 'UDC', 'JAA', 'SAA'], language: 'Hindi',
    durationSeconds: 900, scoringStrategy: 'aiims_cre_typing_v1', minimumKeystrokes: 2250, minimumNetWpm: 30,
    penaltyStrokesPerMistake: 50,
    keyboardOptions: ['Mangal InScript'], branchRestrictedKeyboardOptions: ['Kruti Dev 010 (branch-permitted only)'], branchPermittedKeyboardOptions: [],
    passageFormats: ['paragraph', 'tabbed'], wordHighlightingEnabled: false,
    errorHighlightingEnabled: false, autoScrollEnabled: false, backspaceAllowed: true, backspaceStatus: 'The supplied AIIMS CRE rules do not specify Backspace; enabled as the current simulator configuration, not an asserted official rule.', retypeAllowed: false, retypeStatus: 'Retyping is not specified in the supplied AIIMS CRE rules; disabled as a simulator default.', deleteAllowed: false, arrowKeysAllowed: false, pasteDisabled: true, keyboardLockedAtStart: true, inputMode: 'screen-to-screen', practiceOnly: true, qualificationStatus: 'User-supplied AIIMS CRE simulator rules; exact post/cycle match requires review against the controlling notice.', editingControlsStatus: 'Delete and arrow-key rules are not specified; disabled as simulator defaults. Backspace remains enabled only as the current simulator configuration, not as a verified official rule.'
  }),
  'AIIMS_CRE_DEO_GRADE_A_EN': Object.freeze({
    group: 'AIIMS CRE', posts: ['DEO Grade A'], language: 'English',
    durationSeconds: 900, scoringStrategy: 'aiims_cre_typing_v1', minimumKeystrokes: 2000, minimumNetWpm: null, minimumNetKeystrokesPerHour: 8000,
    penaltyStrokesPerMistake: 50, keyboardOptions: [], passageFormats: ['paragraph', 'tabbed'],
    wordHighlightingEnabled: false, errorHighlightingEnabled: false, autoScrollEnabled: false, backspaceAllowed: true, backspaceStatus: 'The supplied AIIMS CRE rules do not specify Backspace; enabled as the current simulator configuration, not an asserted official rule.', retypeAllowed: false, retypeStatus: 'Retyping is not specified in the supplied AIIMS CRE rules; disabled as a simulator default.', deleteAllowed: false, arrowKeysAllowed: false, pasteDisabled: true, keyboardLockedAtStart: true, inputMode: 'screen-to-screen', practiceOnly: true, qualificationStatus: 'User-supplied AIIMS CRE simulator rules; exact post/cycle match requires review against the controlling notice.', editingControlsStatus: 'Delete and arrow-key rules are not specified; disabled as simulator defaults. Backspace remains enabled only as the current simulator configuration, not as a verified official rule.'
  })
});

function parseProfileConfiguration(value) {
  if (value && typeof value === 'object' && !Array.isArray(value)) return value;
  if (typeof value === 'string') {
    try { const parsed = JSON.parse(value); return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {}; }
    catch { return {}; }
  }
  return {};
}

export function getAiimsCreProfile(examOrCode) {
  const exam = examOrCode && typeof examOrCode === 'object' ? examOrCode : null;
  const code = String(exam ? (exam.code ?? exam.exam_code ?? '') : (examOrCode ?? '')).trim().toUpperCase();
  const base = AIIMS_CRE_PROFILES[code];
  if (!base) return null;
  const stored = parseProfileConfiguration(exam?.profile_configuration ?? exam?.exam_profile_configuration);
  const directOverride = exam?.aiims_cre_config;
  const override = directOverride && typeof directOverride === 'object'
    ? directOverride
    : stored.aiims_cre_config && typeof stored.aiims_cre_config === 'object' ? stored.aiims_cre_config : {};
  const profile = { ...base, ...override, group: base.group, posts: base.posts, language: base.language, practiceOnly: base.practiceOnly, qualificationStatus: base.qualificationStatus };
  const configuredDuration = Number(profile.durationSeconds ?? (Number(exam?.duration_minutes) * 60));
  profile.durationSeconds = Number.isFinite(configuredDuration) && configuredDuration > 0 ? configuredDuration : Number(base.durationSeconds);
  profile.minimumKeystrokes = Number(profile.minimumKeystrokes);
  profile.minimumNetWpm = profile.minimumNetWpm === null || profile.minimumNetWpm === '' ? null : Number(profile.minimumNetWpm);
  profile.minimumNetKeystrokesPerHour = profile.minimumNetKeystrokesPerHour == null || profile.minimumNetKeystrokesPerHour === '' ? null : Number(profile.minimumNetKeystrokesPerHour);
  profile.penaltyStrokesPerMistake = Number(profile.penaltyStrokesPerMistake ?? 50);
  const requestedKeyboardOptions = Array.isArray(profile.keyboardOptions) ? profile.keyboardOptions.map(String) : [];
  const branchPermittedKeyboardOptions = Array.isArray(profile.branchPermittedKeyboardOptions)
    ? profile.branchPermittedKeyboardOptions.map(String)
    : [];
  profile.branchRestrictedKeyboardOptions = Array.isArray(base.branchRestrictedKeyboardOptions)
    ? base.branchRestrictedKeyboardOptions.map(String)
    : [];
  profile.branchPermittedKeyboardOptions = branchPermittedKeyboardOptions.filter(option =>
    profile.branchRestrictedKeyboardOptions.includes(option)
  );
  profile.keyboardOptions = [
    ...requestedKeyboardOptions.filter(option => option === 'Mangal InScript'),
    ...profile.branchRestrictedKeyboardOptions.filter(option => profile.branchPermittedKeyboardOptions.includes(option))
  ];
  profile.passageFormats = Array.isArray(profile.passageFormats) ? profile.passageFormats.map(String) : [];
  profile.code = code; profile.backspaceAllowed = base.backspaceAllowed; profile.deleteAllowed = base.deleteAllowed; profile.arrowKeysAllowed = base.arrowKeysAllowed; profile.pasteDisabled = base.pasteDisabled; profile.retypeAllowed = base.retypeAllowed; profile.keyboardLockedAtStart = base.keyboardLockedAtStart;
  return profile;
}

/**
 * AIIMS CRE scoring uses a five-strokes-per-word denominator. Full mistakes
 * count as 1 and half mistakes as 0.5; no ignored-error category is inferred.
 */
function aiimsMistakeCounts(analysis) {
  const rows = Array.isArray(analysis?.rows) ? analysis.rows : [];
  if (!rows.length) {
    return {
      fullMistakes: Math.max(0, Number(analysis?.summary?.fullMistakes) || 0) +
        Math.max(0, Number(analysis?.wordStats?.unattemptedWords) || 0),
      halfMistakes: Math.max(0, Number(analysis?.summary?.halfMistakes) || 0)
    };
  }
  let fullMistakes = 0;
  let halfMistakes = 0;
  for (const row of rows) {
    const status = String(row?.status ?? '');
    const errorType = String(row?.errorType ?? '');
    const isFullMistake = ['missing', 'extra', 'wrong'].includes(status) ||
      (status === 'partial' && ['spelling', 'transposition'].includes(errorType));
    let halfUnits = 0;
    if (!isFullMistake && status === 'partial') {
      halfUnits += errorType === 'case-and-punctuation' ? 2 : 1;
    }
    if (row?.spacingError) halfUnits += 1;
    // AIIMS caps the total penalty for any one word at one full mistake.
    if (isFullMistake || halfUnits >= 2) fullMistakes += 1;
    else if (halfUnits === 1) halfMistakes += 1;
  }
  // Once gross input is sufficient, every untouched trailing word is a full omission.
  fullMistakes += Math.max(0, Number(analysis?.wordStats?.unattemptedWords) || 0);
  return { fullMistakes, halfMistakes };
}

export function evaluateAiimsCreTyping({ typedKeystrokes, analysis, durationSeconds = 900, penaltyStrokesPerMistake = 50 }) {
  const duration = Number(durationSeconds);
  if (!Number.isFinite(duration) || duration <= 0 || duration % 60 !== 0) {
    throw new RangeError('AIIMS CRE timed sessions require a valid whole-minute duration.');
  }
  const typed = Math.max(0, Math.floor(Number(typedKeystrokes) || 0));
  const { fullMistakes, halfMistakes } = aiimsMistakeCounts(analysis);
  const totalMistakes = fullMistakes + halfMistakes / 2;
  const penaltyStrokes = Math.max(0, Number(penaltyStrokesPerMistake) || 0) * totalMistakes;
  const denominator = 5 * (duration / 60);
  const grossWpm = Number((typed / denominator).toFixed(2));
  const netWpm = Number((Math.max(0, typed - penaltyStrokes) / denominator).toFixed(2));
  const accuracy = grossWpm > 0 ? Number((netWpm / grossWpm * 100).toFixed(1)) : 0;
  return {
    grossWPM: grossWpm, netWPM: netWpm, typedKeystrokes: typed, grossKeystrokesPerHour: Number((typed / (duration / 3600)).toFixed(2)),
    netKeystrokesPerHour: Number((Math.max(0, typed - penaltyStrokes) / (duration / 3600)).toFixed(2)), accuracy, errorCount: totalMistakes,
    fullMistakes, halfMistakes, totalMistakes, penaltyStrokes, typedLength: typed,
    elapsed: duration, qualified: false, scoringStrategy: 'aiims_cre_typing_v1',
    summary: { ...(analysis?.summary ?? {}), fullMistakes, halfMistakes, totalMistakes },
    requirements: {}
  };
}

export function applyAiimsCreQualification(result, examOrCode) {
  const profile = getAiimsCreProfile(examOrCode);
  if (!profile) return result;
  const achievedKeystrokes = Number(result.typedKeystrokes ?? result.typedLength) || 0;
  const keystrokeGateMet = achievedKeystrokes >= profile.minimumKeystrokes;
  if (!keystrokeGateMet) {
    return {
      ...result,
      netWPM: 0,
      netKeystrokesPerHour: 0,
      accuracy: 0,
      errorCount: 0,
      errorPercentage: null,
      fullMistakes: 0,
      halfMistakes: 0,
      totalMistakes: 0,
      penaltyStrokes: 0, summary: result.summary && typeof result.summary === 'object' ? { ...result.summary, fullMistakes: 0, halfMistakes: 0, totalMistakes: 0, errorCount: 0, netWPM: 0, accuracy: 0 } : result.summary,
      qualified: false,
      attemptStatus: 'insufficient-attempt',
      qualificationStatus: 'Insufficient Attempt',
      errorCheckingPerformed: false,
      minimumKeystrokes: profile.minimumKeystrokes,
      typedKeystrokes: achievedKeystrokes,
      minimumNetWPM: profile.minimumNetWpm,
      minimumNetKeystrokesPerHour: profile.minimumNetKeystrokesPerHour ?? null,
      keystrokeGateMet: false,
      speedGateMet: false,
      wpmGateMet: false,
      kdpHGateMet: false,
      practiceOnly: profile.practiceOnly === true,
      requirements: {
        keystrokes: { required: profile.minimumKeystrokes, achieved: achievedKeystrokes, met: false },
        errorChecking: { required: 'Minimum gross input first', achieved: 'Not performed', met: false }
      }
    };
  }
  const wpmGateMet = profile.minimumNetWpm === null || result.netWPM >= profile.minimumNetWpm;
  const kdpHGateMet = profile.minimumNetKeystrokesPerHour == null || result.netKeystrokesPerHour >= profile.minimumNetKeystrokesPerHour;
  const speedGateMet = wpmGateMet && kdpHGateMet;
  return {
    ...result, qualified: keystrokeGateMet && speedGateMet,
    minimumKeystrokes: profile.minimumKeystrokes, typedKeystrokes: achievedKeystrokes, minimumNetWPM: profile.minimumNetWpm,
    minimumNetKeystrokesPerHour: profile.minimumNetKeystrokesPerHour ?? null,
    keystrokeGateMet, speedGateMet, wpmGateMet, kdpHGateMet,
    practiceOnly: profile.practiceOnly === true,
    qualificationStatus: profile.qualificationStatus || null,
    requirements: {
      keystrokes: { required: profile.minimumKeystrokes, achieved: achievedKeystrokes, met: keystrokeGateMet },
      ...(profile.minimumNetWpm === null ? {} : { netWPM: { required: profile.minimumNetWpm, achieved: result.netWPM, met: wpmGateMet } }),
      ...(profile.minimumNetKeystrokesPerHour == null ? {} : { netKeystrokesPerHour: { required: profile.minimumNetKeystrokesPerHour, achieved: result.netKeystrokesPerHour, met: kdpHGateMet } })
    }
  };
}
