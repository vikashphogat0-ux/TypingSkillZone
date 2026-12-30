import { countKeystrokes } from './typing-evaluator.js';
import { getAiimsCreProfile } from './aiims-cre-config.js';
import { validateAhcTypingPassage } from './ahc-typing-config.js';
import { validateDelhiPoliceHcmPassage } from './delhi-police-hcm-config.js';
import { validateDelhiPoliceAwotpoPassage } from './delhi-police-awotpo-config.js';
import { validateUpPoliceTypingPassage } from './up-police-typing-config.js';
import { validateNativeExamPassage } from './native-exam-profiles.js';
import { validateConfiguredTimedPracticePassage } from './timed-practice-rules.js';
export function validateExamPassageRules(exam, content, format, formatterConfig) {
  const hcm = validateDelhiPoliceHcmPassage(exam, content); if (hcm) return hcm;
  const awotpo = validateDelhiPoliceAwotpoPassage(exam, content); if (awotpo) return awotpo;
  const aiims = getAiimsCreProfile(exam);
  if (aiims) {
    if (!aiims.passageFormats.includes(String(format ?? '').toLowerCase())) return 'AIIMS CRE passages must use paragraph or tabbed formatting.';
    const keys = countKeystrokes(content);
    if (keys < aiims.minimumKeystrokes) return 'AIIMS CRE requires at least ' + aiims.minimumKeystrokes.toLocaleString('en-IN') + ' examination-text keystrokes; this passage has ' + keys.toLocaleString('en-IN') + '.';
  }
  const ahc = validateAhcTypingPassage(exam, content, format, formatterConfig); if (ahc) return ahc;
  const up = validateUpPoliceTypingPassage(exam, content, format); if (up) return up;
  const native = validateNativeExamPassage(exam, content, format); if (native) return native;
  return validateConfiguredTimedPracticePassage(exam, content, format, formatterConfig);
}
