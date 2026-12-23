/**
 * Delhi Police Head Constable AWO/TPO 2025 English word-processing profile.
 * Source: SSC Notice of DPHCT 2025, paragraph 24, pages 22–23.
 * Keyboard/editing behavior not specified by the notice remains simulator-only.
 */
import { countKeystrokes } from './typing-evaluator.js';

export const DELHI_POLICE_AWOTPO_PROFILE = Object.freeze({
  code: 'DELHI_POLICE_HC_AWOTPO_2025_EN',
  family: 'DELHI_POLICE',
  name: 'Delhi Police Head Constable AWO/TPO 2025 — English Word Processing',
  recruitmentCycle: 'Delhi Police HC AWO/TPO Examination 2025',
  language: 'English',
  durationSeconds: 900,
  minimumPassageWords: 200,
  maximumPassageWords: 200,
  minimumKeystrokes: 1000,
  maximumErrorsExclusive: 25,
  scoringStrategy: 'delhi_police_awotpo_word_processing_2025_v1',
  qualificationOnly: true,
  inputMode: 'paper-to-screen',
  inputModeStatus: 'Official notice specifies a printed 200-word English passage entered in MS Word.',
  keyboardOptions: ['English (US)'],
  keyboardPolicy: 'Physical keyboard layout is not prescribed by the 2025 notice; English (US) is a simulator default.',
  inputRestrictionsStatus: 'Backspace, Delete, arrow-key, paste and retyping rules are not specified by the 2025 notice; configured behavior is simulator-only.',
  retypeAllowed: false,
  retypePolicyStatus: 'Not specified by the 2025 notice; same-session retyping is disabled as a simulator default.',
  errorHighlightingEnabled: false,
  errorHighlightingStatus: 'Live error display is not specified by the 2025 notice; hidden during the simulator test.',
  sourceUrl: 'https://ssc.gov.in/api/attachment/uploads/masterData/NoticeBoards/Notice_of_DPHCT_2025.pdf',
  sourceStatus: 'official_ssc_dphct_2025_notice_verified_paragraph_24',
  sourceReference: 'Paragraph 24, pages 22–23'
});

export function getDelhiPoliceAwotpoProfile(examOrCode) {
  const code = String(
    examOrCode && typeof examOrCode === 'object'
      ? (examOrCode.code ?? examOrCode.exam_code ?? '')
      : (examOrCode ?? '')
  ).trim().toUpperCase();
  return code === DELHI_POLICE_AWOTPO_PROFILE.code ? DELHI_POLICE_AWOTPO_PROFILE : null;
}

export function validateDelhiPoliceAwotpoPassage(examOrCode, passage) {
  if (!getDelhiPoliceAwotpoProfile(examOrCode)) return null;
  const words = String(passage ?? '').trim().split(/\s+/u).filter(Boolean).length;
  if (words !== 200) return 'Delhi Police HC AWO/TPO 2025 requires an English passage containing exactly 200 words.';
  return null;
}

export function evaluateDelhiPoliceAwotpoTyping({ analysis, typedText, durationSeconds, profile = DELHI_POLICE_AWOTPO_PROFILE }) {
  if (!analysis) throw new TypeError('Delhi Police AWO/TPO scoring requires a typing analysis.');
  const duration = Number(durationSeconds || profile.durationSeconds);
  if (!Number.isFinite(duration) || duration <= 0) throw new RangeError('Delhi Police AWO/TPO duration must be positive.');
  const keystrokes = countKeystrokes(String(typedText ?? ''));
  const errors = Math.max(0, Number(analysis.summary?.wordErrorCount) || 0);
  const grossWords = keystrokes / 5;
  const netWords = Math.max(0, grossWords - errors);
  const minutes = duration / 60;
  const grossWPM = Number((grossWords / minutes).toFixed(2));
  const netWPM = Number((netWords / minutes).toFixed(2));
  const keystrokeGateMet = keystrokes >= profile.minimumKeystrokes;
  const errorGateMet = errors < profile.maximumErrorsExclusive;
  const qualified = keystrokeGateMet && errorGateMet;
  return {
    grossWPM,
    netWPM,
    accuracy: Number(Math.max(0, 100 - errors / profile.maximumPassageWords * 100).toFixed(2)),
    errorCount: errors,
    typedKeystrokes: keystrokes,
    minimumKeystrokes: profile.minimumKeystrokes,
    minimumKeystrokesMet: keystrokeGateMet,
    maximumErrors: profile.maximumErrorsExclusive - 1,
    errorGateMet,
    qualified,
    qualificationOnly: true,
    practiceOnly: false,
    scoringStrategy: profile.scoringStrategy,
    elapsed: duration,
    marksObtained: null,
    maximumMarks: null,
    minimumMarks: null
  };
}
