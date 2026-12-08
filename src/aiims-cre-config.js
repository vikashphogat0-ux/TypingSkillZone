export const AIIMS_CRE_PROFILES = Object.freeze({
  'AIIMS_CRE_LDC_UDC_JAA_SAA_EN': Object.freeze({
    group: 'AIIMS CRE', posts: ['LDC', 'UDC', 'JAA', 'SAA'], language: 'English',
    durationSeconds: 900, minimumKeystrokes: 2625, minimumNetWpm: 35,
    keyboardOptions: [], passageFormats: ['paragraph', 'tabbed']
  }),
  'AIIMS_CRE_LDC_UDC_JAA_SAA_HI_MANGAL': Object.freeze({
    group: 'AIIMS CRE', posts: ['LDC', 'UDC', 'JAA', 'SAA'], language: 'Hindi',
    durationSeconds: 900, minimumKeystrokes: 2250, minimumNetWpm: 30,
    keyboardOptions: ['Mangal Inscript'], passageFormats: ['paragraph', 'tabbed']
  }),
  'AIIMS_CRE_LDC_UDC_JAA_SAA_HI_KRUTI': Object.freeze({
    group: 'AIIMS CRE', posts: ['LDC', 'UDC', 'JAA', 'SAA'], language: 'Hindi',
    durationSeconds: 900, minimumKeystrokes: 2250, minimumNetWpm: 30,
    keyboardOptions: ['Kruti Dev 010 (branch-permitted only)'], passageFormats: ['paragraph', 'tabbed']
  }),
  'AIIMS_CRE_LDC_UDC_JAA_SAA_HI': Object.freeze({
    group: 'AIIMS CRE', posts: ['LDC', 'UDC', 'JAA', 'SAA'], language: 'Hindi',
    durationSeconds: 900, minimumKeystrokes: 2250, minimumNetWpm: 30,
    keyboardOptions: ['Mangal Inscript', 'Kruti Dev 010 (branch-permitted only)'],
    passageFormats: ['paragraph', 'tabbed']
  }),
  'AIIMS_CRE_DEO_GRADE_A_EN': Object.freeze({
    group: 'AIIMS CRE', posts: ['DEO Grade A'], language: 'English',
    durationSeconds: 900, minimumKeystrokes: 2000, minimumNetWpm: null,
    keyboardOptions: [], passageFormats: ['paragraph', 'tabbed']
  })
});

export function getAiimsCreProfile(examCode) {
  return AIIMS_CRE_PROFILES[String(examCode ?? '').trim().toUpperCase()] || null;
}

/**
 * AIIMS CRE scoring uses a 15-minute, five-strokes-per-word denominator.
 * Full mistakes count as 1; half mistakes count as 0.5; no ignored-error
 * category or automatic error relaxation is inferred.
 */
export function evaluateAiimsCreTyping({ typedKeystrokes, analysis, durationSeconds = 900 }) {
  const duration = Number(durationSeconds);
  if (!Number.isFinite(duration) || duration !== 900) {
    throw new RangeError('AIIMS CRE timed sessions must use the configured 15-minute duration.');
  }
  const typed = Math.max(0, Math.floor(Number(typedKeystrokes) || 0));
  const fullMistakes = Math.max(0, Number(analysis?.summary?.fullMistakes) || 0);
  const halfMistakes = Math.max(0, Number(analysis?.summary?.halfMistakes) || 0);
  const totalMistakes = fullMistakes + halfMistakes / 2;
  const penaltyStrokes = 50 * totalMistakes;
  const denominator = 5 * 15;
  const grossWpm = Number((typed / denominator).toFixed(2));
  const netWpm = Number((Math.max(0, typed - penaltyStrokes) / denominator).toFixed(2));
  const accuracy = grossWpm > 0 ? Number((netWpm / grossWpm * 100).toFixed(1)) : 0;
  return {
    grossWPM: grossWpm,
    netWPM: netWpm,
    accuracy,
    errorCount: totalMistakes,
    fullMistakes,
    halfMistakes,
    totalMistakes,
    penaltyStrokes,
    typedLength: typed,
    elapsed: duration,
    qualified: false,
    requirements: {}
  };
}

export function applyAiimsCreQualification(result, examCode) {
  const profile = getAiimsCreProfile(examCode);
  if (!profile) return result;
  const keystrokeGateMet = result.typedLength >= profile.minimumKeystrokes;
  const speedGateMet = profile.minimumNetWpm === null || result.netWPM >= profile.minimumNetWpm;
  return {
    ...result,
    qualified: keystrokeGateMet && speedGateMet,
    minimumKeystrokes: profile.minimumKeystrokes,
    minimumNetWPM: profile.minimumNetWpm,
    keystrokeGateMet,
    speedGateMet,
    requirements: {
      keystrokes: { required: profile.minimumKeystrokes, achieved: result.typedLength, met: keystrokeGateMet },
      ...(profile.minimumNetWpm === null ? {} : {
        netWPM: { required: profile.minimumNetWpm, achieved: result.netWPM, met: speedGateMet }
      })
    }
  };
}
