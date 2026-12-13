-- Delhi Police Head Constable (Ministerial) English and Hindi practice profiles.
-- Additive and idempotent: creates only the two examination catalogue entries.
-- Does not alter students, passages, sessions, historical results or other profiles.
-- The ruleset reflects the supplied TypingSkillZone configuration; verify against the
-- applicable official recruitment notice before representing it as an official rule.

INSERT OR IGNORE INTO examinations (
  code, name, description, language, keyboard, duration_minutes, passing_wpm,
  passing_accuracy, evaluation_mode, error_penalty, max_errors, backspace_allowed,
  delete_allowed, arrow_keys_allowed, paste_disabled, show_errors_live,
  passage_format, input_mode, status, display_order, profile_configuration
) VALUES
(
  'DELHI_POLICE_HCM_EN',
  'Delhi Police Head Constable (Ministerial) - English',
  '10-minute paper-to-screen typing practice. Minimum 30 net WPM, 400-word passage and 25-mark net-speed slab scoring. Backspace and retyping allowed.',
  'English', 'English (layout not specifically prescribed)', 10, 30, 0, 'word', 1, NULL,
  1, 0, 0, 1, 0, 'continuous', 'paper-to-screen', 'active', 9201,
  '{"delhi_police_hcm_config":{"language":"English","durationSeconds":600,"minimumNetWpm":30,"minimumWords":400,"minimumKeystrokes":2000,"maximumMarks":25,"minimumMarks":10,"inputMode":"paper-to-screen","allowedInputModes":["paper-to-screen"],"backspaceAllowed":true,"retypeAllowed":true,"evaluationMode":"whole-word","errorPenaltyWpm":1,"scoringStrategy":"delhi_police_hcm_marks_v1","scoringPolicyId":"DELHI_POLICE_HCM_TYPING_2025_USER_SUPPLIED_V1","keyboardOptions":[],"sourceVerification":"pending_official_notice"}}'
),
(
  'DELHI_POLICE_HCM_HI',
  'Delhi Police Head Constable (Ministerial) - Hindi',
  '10-minute paper-to-screen typing practice. Minimum 25 net WPM, 350-word passage and 25-mark net-speed slab scoring. Backspace and retyping allowed. Hindi keyboard options subject to recruitment-cycle instructions.',
  'Hindi', 'Mangal Inscript / Remington GAIL / Kruti Dev', 10, 25, 0, 'word', 1, NULL,
  1, 0, 0, 1, 0, 'continuous', 'paper-to-screen', 'active', 9202,
  '{"delhi_police_hcm_config":{"language":"Hindi","durationSeconds":600,"minimumNetWpm":25,"minimumWords":350,"minimumKeystrokes":1750,"maximumMarks":25,"minimumMarks":10,"inputMode":"paper-to-screen","allowedInputModes":["paper-to-screen"],"backspaceAllowed":true,"retypeAllowed":true,"evaluationMode":"whole-word","errorPenaltyWpm":1,"scoringStrategy":"delhi_police_hcm_marks_v1","scoringPolicyId":"DELHI_POLICE_HCM_TYPING_2025_USER_SUPPLIED_V1","keyboardOptions":["Mangal Inscript","Remington GAIL","Kruti Dev"],"sourceVerification":"pending_official_notice"}}'
);
