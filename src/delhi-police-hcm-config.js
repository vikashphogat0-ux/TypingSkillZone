/**
 * Delhi Police Head Constable (Ministerial) typing simulator profile.
 *
 * The official 2025 SSC/Delhi Police notice verifies duration, speed thresholds, passage minimums,
 * marks slabs and one-word-per-mistake scoring. Keyboard and editing controls remain simulator defaults.
 */
import { countKeystrokes } from './typing-evaluator.js';

export const DELHI_POLICE_HCM_RULESET_ID = 'DELHI_POLICE_HCM_TYPING_OFFICIAL_2025_POLICY_V1';
export const DELHI_POLICE_HCM_SCORING_STRATEGY = 'delhi_police_hcm_marks_v1';

const MARKS_SLABS = Object.freeze({
  English: Object.freeze([
    { min: 0, maxExclusive: 30, marks: 0, qualified: false },
    { min: 30, maxExclusive: 31, marks: 10, qualified: true },
    { min: 31, maxExclusive: 36, marks: 12, qualified: true },
    { min: 36, maxExclusive: 41, marks: 15, qualified: true },
    { min: 41, maxExclusive: 46, marks: 18, qualified: true },
    { min: 46, maxInclusive: 50, marks: 21, qualified: true },
    { minExclusive: 50, maxExclusive: Infinity, marks: 25, qualified: true }
  ]),
  Hindi: Object.freeze([
    { min: 0, maxExclusive: 25, marks: 0, qualified: false },
    { min: 25, maxExclusive: 26, marks: 10, qualified: true },
    { min: 26, maxExclusive: 31, marks: 12, qualified: true },
    { min: 31, maxExclusive: 36, marks: 15, qualified: true },
    { min: 36, maxExclusive: 41, marks: 18, qualified: true },
    { min: 41, maxInclusive: 45, marks: 21, qualified: true },
    { minExclusive: 45, maxExclusive: Infinity, marks: 25, qualified: true }
  ])
});

export const DELHI_POLICE_HCM_PROFILES = Object.freeze({
  DELHI_POLICE_HCM_EN: Object.freeze({
    code: 'DELHI_POLICE_HCM_EN',
    language: 'English',
    keyboardOptions: [],
    passageFormats: ['normal', 'continuous', 'paragraph', 'tabbed'],
    fontFamilyOptions: ['times-new-roman', 'arial', 'ibm-plex-mono', 'courier-new'],
    defaultFontFamily: 'times-new-roman',
    fontFamilyLocked: false,
    durationSeconds: 600,
    minimumNetWpm: 30,
    minimumWords: 400,
    minimumKeystrokes: 2000,
    maximumMarks: 25,
    minimumMarks: 10,
    inputMode: 'paper-to-screen',
    allowedInputModes: ['paper-to-screen'],
    backspaceAllowed: true,
    retypeAllowed: true,
    deleteAllowed: false,
    arrowKeysAllowed: false,
    evaluationMode: 'whole-word',
    errorPenaltyWpm: 1,
    scoringStrategy: DELHI_POLICE_HCM_SCORING_STRATEGY,
    scoringPolicyId: DELHI_POLICE_HCM_RULESET_ID,
    practiceOnly: false,
    qualificationStatus: 'Official 2025 qualifying typing test; scoring rules verified.',
    sourceUrl: 'https://ssc.gov.in/api/attachment/uploads/masterData/NoticeBoards/Notice_of_DPHCM_2025.pdf',
    sourceStatus: 'official_2025_notice_scoring_verified_simulator_controls_provisional',
    scoringStatus: 'official_2025_notice_verified',
    inputRestrictionsStatus: 'Backspace and retyping from the beginning after finishing early are enabled per the supplied simulator rules; Delete and arrow navigation are not specified and are disabled by default.',
    keyboardOptionsStatus: 'Hindi keyboard choices are simulator options; the official notice does not prescribe a physical layout.',
    marksSlabs: MARKS_SLABS.English
  }),
  DELHI_POLICE_HCM_HI: Object.freeze({
    code: 'DELHI_POLICE_HCM_HI',
    language: 'Hindi',
    keyboardOptions: ['Mangal Inscript', 'Remington GAIL', 'Kruti Dev 010'],
    passageFormats: ['normal', 'continuous', 'paragraph', 'tabbed'],
    fontFamilyOptions: ['mangal'],
    defaultFontFamily: 'mangal',
    fontFamilyLocked: true,
    durationSeconds: 600,
    minimumNetWpm: 25,
    minimumWords: 350,
    minimumKeystrokes: 1750,
    maximumMarks: 25,
    minimumMarks: 10,
    inputMode: 'paper-to-screen',
    allowedInputModes: ['paper-to-screen'],
    backspaceAllowed: true,
    retypeAllowed: true,
    deleteAllowed: false,
    arrowKeysAllowed: false,
    evaluationMode: 'whole-word',
    errorPenaltyWpm: 1,
    scoringStrategy: DELHI_POLICE_HCM_SCORING_STRATEGY,
    scoringPolicyId: DELHI_POLICE_HCM_RULESET_ID,
    practiceOnly: false,
    qualificationStatus: 'Official 2025 qualifying typing test; scoring rules verified.',
    sourceUrl: 'https://ssc.gov.in/api/attachment/uploads/masterData/NoticeBoards/Notice_of_DPHCM_2025.pdf',
    sourceStatus: 'official_2025_notice_scoring_verified_simulator_controls_provisional',
    scoringStatus: 'official_2025_notice_verified',
    inputRestrictionsStatus: 'Backspace and retyping from the beginning after finishing early are enabled per the supplied simulator rules; Delete and arrow navigation are not specified and are disabled by default.',
    keyboardOptionsStatus: 'Hindi keyboard choices are simulator options; the official notice does not prescribe a physical layout.',
    marksSlabs: MARKS_SLABS.Hindi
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

export function getDelhiPoliceHcmProfile(examOrCode) {
  const exam = examOrCode && typeof examOrCode === 'object' ? examOrCode : null;
  const code = String(exam ? (exam.code ?? exam.exam_code ?? '') : (examOrCode ?? '')).trim().toUpperCase();
  const base = DELHI_POLICE_HCM_PROFILES[code];
  if (!base) return null;
  const stored = readObject(exam?.profile_configuration ?? exam?.exam_profile_configuration);
  const override = readObject(exam?.delhi_police_hcm_config ?? stored.delhi_police_hcm_config);
  const profile = { ...base, ...override, code: base.code, language: base.language, scoringStrategy: base.scoringStrategy, scoringPolicyId: base.scoringPolicyId, sourceUrl: base.sourceUrl, sourceStatus: base.sourceStatus, scoringStatus: base.scoringStatus, marksSlabs: base.marksSlabs, keyboardOptions: base.keyboardOptions };
  // D1/legacy admin writes may serialize SQLite booleans as 0/1. Normalize
  // this simulator flag before validation and before the timed engine consumes it.
  profile.retypeAllowed = profile.retypeAllowed === true || profile.retypeAllowed === 1 || profile.retypeAllowed === '1';
  profile.configurationErrors = [];
  if (Number(profile.durationSeconds) !== 600) profile.configurationErrors.push('Delhi Police HCM typing duration must be exactly 600 seconds.');
  if (Number(profile.minimumNetWpm) !== (base.language === 'English' ? 30 : 25)) profile.configurationErrors.push('The minimum net-WPM threshold does not match the configured language.');
  if (Number(profile.minimumWords) !== base.minimumWords) profile.configurationErrors.push('The minimum passage word count does not match the configured language.');
  if (Number(profile.minimumKeystrokes) !== base.minimumKeystrokes) profile.configurationErrors.push('The minimum passage keystroke count does not match the configured language.');
  if (Number(profile.maximumMarks) !== 25 || Number(profile.minimumMarks) !== 10) profile.configurationErrors.push('The HCM marks range must be exactly 10 to 25 marks.');
  if (profile.evaluationMode !== 'whole-word') profile.configurationErrors.push('HCM scoring must use whole-word error counting.');
  if (Number(profile.errorPenaltyWpm) !== 1) profile.configurationErrors.push('Each affected whole-word mistake must deduct exactly one WPM.');
  if (profile.scoringStrategy !== DELHI_POLICE_HCM_SCORING_STRATEGY) profile.configurationErrors.push('The HCM marks-slab scoring strategy is not configured.');
  if (profile.inputMode !== 'paper-to-screen') profile.configurationErrors.push('Delhi Police HCM timed attempts must use paper-to-screen mode.');
  if (profile.backspaceAllowed !== true) profile.configurationErrors.push('Backspace must remain enabled for this configured profile.');
  if (profile.retypeAllowed !== true) profile.configurationErrors.push('Retyping from the beginning after finishing early must remain enabled per the supplied simulator rules.');
  profile.configurationValid = profile.configurationErrors.length === 0; profile.deleteAllowed = base.deleteAllowed; profile.arrowKeysAllowed = base.arrowKeysAllowed; profile.pasteDisabled = true;
  return profile;
}

export function countDelhiPoliceHcmWords(text) {
  const source = String(text ?? '').trim();
  return source ? source.split(/\s+/u).length : 0;
}

export function validateDelhiPoliceHcmPassage(examOrCode, content) {
  const profile = getDelhiPoliceHcmProfile(examOrCode);
  if (!profile) return null;
  if (!profile.configurationValid) return 'Delhi Police HCM profile is invalid: ' + profile.configurationErrors.join(' ');
  const words = countDelhiPoliceHcmWords(content);
  const keystrokes = countKeystrokes(content);
  if (words < profile.minimumWords) {
    return 'Delhi Police HCM ' + profile.language + ' passage requires at least ' +
      profile.minimumWords.toLocaleString('en-IN') + ' words; this passage has ' +
      words.toLocaleString('en-IN') + '.';
  }
  if (keystrokes < profile.minimumKeystrokes) {
    return 'Delhi Police HCM ' + profile.language + ' passage requires at least ' +
      profile.minimumKeystrokes.toLocaleString('en-IN') + ' keystrokes; this passage has ' +
      keystrokes.toLocaleString('en-IN') + '.';
  }
  return null;
}

export function evaluateDelhiPoliceHcmTyping({ analysis, typedText, durationSeconds = 600, profile }) {
  if (!profile || !analysis || !profile.configurationValid) {
    throw new TypeError('Delhi Police HCM scoring requires a valid language profile and typing analysis.');
  }
  const duration = Number(durationSeconds);
  if (duration !== 600) throw new RangeError('Delhi Police HCM timed scoring requires exactly 600 seconds.');
  const typedWords = Math.max(0, Number(analysis.wordStats?.typedWords) || 0);
  const typedKeystrokes = countKeystrokes(typedText);
  const detectedMistakes = Math.max(0, Number(analysis.summary?.wordErrorCount) || 0);
  const grossWpm = Number(((typedKeystrokes / 5) / (duration / 60)).toFixed(2));
  const netWpm = Number(Math.max(0, grossWpm - detectedMistakes).toFixed(2));
  const slab = profile.marksSlabs.find(item => (item.minExclusive != null ? netWpm > item.minExclusive : netWpm >= item.min) && (item.maxInclusive != null ? netWpm <= item.maxInclusive : netWpm < item.maxExclusive));
  const marksObtained = slab?.marks ?? 0;
  const qualified = netWpm >= profile.minimumNetWpm && marksObtained >= profile.minimumMarks;
  const accuracy = typedWords ? Number((Math.max(0, typedWords - detectedMistakes) / typedWords * 100).toFixed(2)) : 0;
  return {
    grossWPM: grossWpm,
    netWPM: netWpm,
    accuracy,
    errorCount: detectedMistakes,
    fullMistakes: detectedMistakes,
    halfMistakes: 0,
    totalMistakes: detectedMistakes,
    typedWords,
    typedKeystrokes,
    typedLength: typedKeystrokes,
    correctWords: Math.max(0, Number(analysis.wordStats?.exactWords) || 0),
    wrongWords: Math.max(0, Number(analysis.wordStats?.substitutions) || 0) + Math.max(0, Number(analysis.wordStats?.spellingErrors) || 0),
    omittedWords: Math.max(0, Number(analysis.wordStats?.omissions) || 0),
    extraWords: Math.max(0, Number(analysis.wordStats?.extraWords) || 0),
    marksObtained,
    maximumMarks: profile.maximumMarks,
    minimumMarks: profile.minimumMarks,
    minimumNetWPM: profile.minimumNetWpm,
    elapsed: duration,
    durationSeconds: duration,
    qualified,
    qualification: qualified ? 'Qualified' : 'Not Qualified',
    scoringPolicyId: profile.scoringPolicyId,
    scoringStrategy: profile.scoringStrategy,
    mistakePolicy: 'One whole-word mistake = one WPM deducted; no half mistakes.',
    deductionPerError: 1,
    requirements: {
      netWPM: { required: profile.minimumNetWpm, achieved: netWpm, met: netWpm >= profile.minimumNetWpm },
      marks: { required: profile.minimumMarks, achieved: marksObtained, met: marksObtained >= profile.minimumMarks },
      durationSeconds: { required: 600, achieved: duration, met: true },
      keystrokes: { required: null, achieved: typedKeystrokes, met: true },
      passageWords: { required: profile.minimumWords, achieved: Number(analysis.wordStats?.referenceWords) || 0, met: (Number(analysis.wordStats?.referenceWords) || 0) >= profile.minimumWords }
    }
  };
}
