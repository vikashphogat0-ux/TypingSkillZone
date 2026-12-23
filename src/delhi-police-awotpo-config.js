/**
 * Delhi Police Head Constable AWO/TPO 2025 English word-processing profile.
 * Source: SSC Notice of DPHCT 2025, paragraph 9, page 9.
 * The notice specifies English word processing at 1,000 key depressions in 15 minutes.
 * Passage length, error thresholds, source-display mode and editing controls are not specified.
 */
import { countKeystrokes } from './typing-evaluator.js';

export const DELHI_POLICE_AWOTPO_PROFILE = Object.freeze({
  code: 'DELHI_POLICE_HC_AWOTPO_2025_EN',
  family: 'DELHI_POLICE',
  name: 'Delhi Police Head Constable AWO/TPO 2025 — English Word Processing',
  recruitmentCycle: 'Delhi Police HC AWO/TPO Examination 2025',
  language: 'English',
  durationSeconds: 900,
  minimumKeystrokes: 1000,
  passageLengthStatus: 'Not specified by the official 2025 notice.',
  errorPolicyStatus: 'No separate error ceiling or error-deduction formula is specified by the official 2025 notice; errors are diagnostic only.',
  scoringStrategy: 'delhi_police_awotpo_word_processing_2025_v1',
  qualificationOnly: true,
  inputMode: 'screen-to-screen',
  inputModeStatus: 'The official notice does not specify how the passage is displayed; screen-to-screen is a simulator default.',
  keyboardOptions: ['English (US)'],
  keyboardPolicy: 'Physical keyboard layout is not prescribed by the 2025 notice; English (US) is a simulator default.',
  inputRestrictionsStatus: 'Backspace, Delete, arrow-key, paste and retyping rules are not specified by the 2025 notice; configured behavior is simulator-only.',
  retypeAllowed: false,
  retypePolicyStatus: 'Not specified by the 2025 notice; same-session retyping is disabled as a simulator default.',
  errorHighlightingEnabled: false,
  errorHighlightingStatus: 'Live error display is not specified by the 2025 notice; hidden during the simulator test.',
  sourceUrl: 'https://ssc.gov.in/api/attachment/uploads/masterData/NoticeBoards/Notice_of_DPHCT_2025.pdf',
  sourceStatus: 'official_ssc_dphct_2025_notice_verified_paragraph_9',
  sourceReference: 'Paragraph 9, page 9'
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
  const text = String(passage ?? '').trim();
  if (!text) return 'Delhi Police HC AWO/TPO word-processing practice requires a non-empty English passage.';
  if (/[\u0900-\u097F]/u.test(text)) return 'Delhi Police HC AWO/TPO 2025 word processing is English-only.';
  return null;
}

export function evaluateDelhiPoliceAwotpoTyping({ analysis, typedText, durationSeconds, profile = DELHI_POLICE_AWOTPO_PROFILE }) {
  if (!analysis) throw new TypeError('Delhi Police AWO/TPO scoring requires a typing analysis.');
  const duration = Number(durationSeconds || profile.durationSeconds);
  if (!Number.isFinite(duration) || duration <= 0) throw new RangeError('Delhi Police AWO/TPO duration must be positive.');
  const keystrokes = countKeystrokes(String(typedText ?? ''));
  const errors = Math.max(0, Number(analysis.summary?.wordErrorCount) || 0);
  const characterStats = analysis.characterStats || {};
  const correctCharacters = Math.max(0, Number(characterStats.correctCharacters) || 0);
  const characterErrors = Math.max(0, Number(characterStats.substitutions) || 0) + Math.max(0, Number(characterStats.missingCharacters) || 0) + Math.max(0, Number(characterStats.extraCharacters) || 0);
  const totalCharacters = correctCharacters + characterErrors;
  const diagnosticAccuracy = totalCharacters ? Number((correctCharacters / totalCharacters * 100).toFixed(2)) : null;
  const minutes = duration / 60;
  const grossWords = keystrokes / 5;
  const grossWPM = Number((grossWords / minutes).toFixed(2));
  const keystrokeGateMet = keystrokes >= profile.minimumKeystrokes;
  const qualified = keystrokeGateMet;
  return {
    grossWPM,
    netWPM: grossWPM,
    accuracy: diagnosticAccuracy,
    accuracyStatus: 'Diagnostic only; no official accuracy threshold is specified in the 2025 notice.',
    errorCount: errors,
    typedKeystrokes: keystrokes,
    minimumKeystrokes: profile.minimumKeystrokes,
    minimumKeystrokesMet: keystrokeGateMet,
    maximumErrors: null,
    errorGateMet: null,
    errorPolicyStatus: profile.errorPolicyStatus,
    qualificationStatus: 'Qualifying only; official notice specifies the 1,000-key-depression threshold but no separate error cutoff.',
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
