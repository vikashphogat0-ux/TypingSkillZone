-- AIIMS CRE timed practice profiles.
-- Additive catalogue entries only; no existing examination, student, result or passage rows are modified.
-- The four profile codes map to the dedicated AIIMS CRE scoring adapter in src/aiims-cre-config.js.

INSERT OR IGNORE INTO examinations (
  code, name, description, language, keyboard, duration_minutes, passing_wpm,
  passing_accuracy, evaluation_mode, error_penalty, max_errors, backspace_allowed,
  delete_allowed, arrow_keys_allowed, paste_disabled, show_errors_live,
  passage_format, input_mode, status, display_order
) VALUES
(
  'AIIMS_CRE_LDC_UDC_JAA_SAA_EN',
  'AIIMS CRE - LDC / UDC / JAA / SAA (English)',
  '15-minute AIIMS CRE timed typing practice. Minimum 2,625 keystrokes and 35 net WPM. AIIMS CRE 50-stroke full/half mistake scoring.',
  'English', 'English (layout not specified)', 15, 35, 0, 'character', 0, NULL,
  1, 0, 0, 0, 0, 'paragraph', 'screen-to-screen', 'active', 9001
),
(
  'AIIMS_CRE_LDC_UDC_JAA_SAA_HI_MANGAL',
  'AIIMS CRE - LDC / UDC / JAA / SAA (Hindi - Mangal Inscript)',
  '15-minute AIIMS CRE timed typing practice. Minimum 2,250 keystrokes and 30 net WPM. Mangal Inscript with Mangal Unicode.',
  'Hindi', 'Mangal Inscript', 15, 30, 0, 'character', 0, NULL,
  1, 0, 0, 0, 0, 'paragraph', 'screen-to-screen', 'active', 9002
),
(
  'AIIMS_CRE_LDC_UDC_JAA_SAA_HI_KRUTI',
  'AIIMS CRE - LDC / UDC / JAA / SAA (Hindi - Kruti Dev 010)',
  '15-minute AIIMS CRE timed typing practice. Minimum 2,250 keystrokes and 30 net WPM. Use only where the relevant AIIMS branch permits Kruti Dev 010.',
  'Hindi', 'Kruti Dev 010 (branch-permitted only)', 15, 30, 0, 'character', 0, NULL,
  1, 0, 0, 0, 0, 'paragraph', 'screen-to-screen', 'active', 9003
),
(
  'AIIMS_CRE_DEO_GRADE_A_EN',
  'AIIMS CRE - DEO Grade A (English)',
  '15-minute AIIMS CRE timed typing practice. Minimum 2,000 keystrokes. No WPM threshold is configured because none was supplied for DEO Grade A.',
  'English', 'English (layout not specified)', 15, 0, 0, 'character', 0, NULL,
  1, 0, 0, 0, 0, 'paragraph', 'screen-to-screen', 'active', 9004
);
