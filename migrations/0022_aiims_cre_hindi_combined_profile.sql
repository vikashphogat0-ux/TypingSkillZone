-- Add the combined Hindi AIIMS CRE timed-practice profile.
-- This is additive: it does not alter existing profiles, student records, results or passages.
-- Keyboard choices retain the source rule: Kruti Dev 010 is branch-permitted only.

INSERT OR IGNORE INTO examinations (
  code, name, description, language, keyboard, duration_minutes, passing_wpm,
  passing_accuracy, evaluation_mode, error_penalty, max_errors, backspace_allowed,
  delete_allowed, arrow_keys_allowed, paste_disabled, show_errors_live,
  passage_format, input_mode, status, display_order, profile_configuration
) VALUES (
  'AIIMS_CRE_LDC_UDC_JAA_SAA_HI',
  'AIIMS CRE - LDC / UDC / JAA / SAA (Hindi - Mangal Inscript / Kruti Dev 010)',
  '15-minute AIIMS CRE Hindi timed typing practice. Minimum 2,250 keystrokes and 30 net WPM. Mangal Inscript or Kruti Dev 010 only where the relevant AIIMS branch permits it.',
  'Hindi',
  'Mangal Inscript / Kruti Dev 010 (branch-permitted only)',
  15, 30, 0, 'character', 0, NULL,
  1, 0, 0, 0, 0, 'paragraph', 'screen-to-screen', 'active', 9005,
  '{"aiims_cre_config":{"group":"AIIMS CRE","posts":["LDC","UDC","JAA","SAA"],"language":"Hindi","durationSeconds":900,"minimumKeystrokes":2250,"minimumNetWpm":30,"penaltyStrokesPerMistake":50,"keyboardOptions":["Mangal Inscript","Kruti Dev 010 (branch-permitted only)"],"passageFormats":["paragraph","tabbed"],"wordHighlightingEnabled":false,"errorHighlightingEnabled":false,"autoScrollEnabled":false,"backspaceAllowed":true}}'
);
